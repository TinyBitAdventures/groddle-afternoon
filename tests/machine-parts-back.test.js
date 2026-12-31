/**
 * Parts back onto a placed machine stand, in place (lane partsback, Austin 2026-11-28: "players can put
 * parts back onto a placed machine stand in place"). Lane pitstopk (#781) made Disassemble take one part
 * at a time off a placed machine and leave the stand standing, as Glitch did; putting a part back meant
 * picking the machine up. Glitch put them back where it stood (glitch-GameServerJS, CC0):
 *
 * - the standing Machine Stand: add component (machine_stand.js 31-111: "Add the next piece of this
 *   machine. Takes 20 energy", any first part, "You don't have any parts that can go here!"), and with
 *   Master Assembler assemble a <machine> (136-400: every part at once, no energy);
 * - a machine part way built: place (fuelmaker.js 107-200: "Place the next part of this machine", only
 *   getNextPartClass fits, "You don't have the next part."), then install (202-294: "Install the
 *   current machine part. Costs $energy_cost energy", 20 / 10 / 15 by step, getEnergyCost 687-693;
 *   2000 ms, 1000 with Speedy Assembler); a part loosened by Disassemble is installed again the same way;
 * - the folded stand: assemble (machine_stand.js 652-740: "Assemble into a Machine Stand. Requires 20
 *   energy", "You don't have enough energy!"), which is where the Pit Stop's run starts (onAssembled 797).
 * A part that is not the next one is refused with the part's own words (machine_stand.js place 584:
 * "There are no nearby machines currently in need of this part."), out of order or for another machine.
 *
 * Run: node --test tests/machine-parts-back.test.js
 */
import assert from 'node:assert/strict';
import { after, before, describe, it } from 'node:test';
import { join } from 'node:path';
import { execFileSync } from 'node:child_process';

import { loadContentCatalogsFromDir, resetContentCatalogs } from '../public/js/content-catalogs.js?v=289bb045';
import { createQuestState, getQuestProgress } from '../public/js/quests.js?v=6c201188';
import { acceptOffer, routeQuestEvent } from '../public/js/quest-offers.js?v=f4fd6cb0';
import { ARMED_STEPS } from '../public/js/quest-armed.js?v=08dee976';
import { HOME_MACHINE_TEXT, buildAct, buildChoices, normalizeMachine, placedMachineVerbs } from '../public/js/home-machines.js?v=681381b2';
import { HAS_SITE, SITE_DIR } from '../tools/repos.mjs';
import { HAS_PHP, PHP } from './php.js';
import { supplyFeature } from '../public/js/features/supply-feature.js?v=e349a72d';
import { homeMachinesFeature } from '../public/js/features/home-machines-feature.js?v=62c1dcf2';
import { homesFeature } from '../public/js/features/homes-feature.js?v=abdb792f';
import { addItem, countItem } from '../public/js/inventory.js?v=f2b875a0';
import { createToolConditionState } from '../public/js/tools.js?v=4c56dd02';
import { Display, FakeEl, fakePixi } from './fake-scene.js';

const PIT = 'engineering_assemble_machine';
const FLAG = 'machine_shop_pit_stop_complete';
const ID = 'hm-00000000000000f2';
const NOT_NEEDED = 'There are no nearby machines currently in need of this part.';

before(async () => {
  resetContentCatalogs();
  await loadContentCatalogsFromDir(join(import.meta.dirname, '..', 'public', 'assets', 'content'));
});

const ids = (verbs) => verbs.map((v) => `${v.id}${v.enabled === false ? '!' : ''}`);
const verb = (verbs, id) => verbs.find((v) => v.id === id);

describe('the rules: Glitch\'s verbs on a stand or a machine part way built', () => {
  const fuel = normalizeMachine({ id: ID, class: 'fuelmaker', place: 'house', rx: 400, fuel: 80 });
  const stand = normalizeMachine({ id: ID, class: 'machine_stand', place: 'house', rx: 400, fuel: 0, step: 1 });
  const pack = (items) => (cls) => items[cls] || 0;
  const base = { me: 'you', mayTake: true, learned: ['engineering_1', 'fuelmaking_1'], now: 1000, energy: 100, upgrades: [], count: pack({}) };

  it('the standing stand: Add component (any first part) and Disassemble; with Master Assembler, Assemble a Fuelmaker', () => {
    const verbs = placedMachineVerbs(stand, { ...base, count: pack({ fuelmaker_case: 1 }) });
    assert.deepEqual(ids(verbs).sort(), ['machine_add_component', 'machine_disassemble']);
    const add = verb(verbs, 'machine_add_component');
    assert.equal(add.label, 'Add component');
    assert.equal(add.tooltip, 'Add the next piece of this machine. Takes 20 energy');
    assert.equal(add.picker, 'add_component');
    assert.equal(add.emptyMsg, "You don't have any parts that can go here!");
    assert.equal(verb(placedMachineVerbs(stand, { ...base, learned: [] }), 'machine_add_component').reason, 'You need to know Engineering to do this.');
    assert.equal(verb(placedMachineVerbs(stand, { ...base, energy: 20 }), 'machine_add_component').reason, "You don't have enough energy to do that!");
    // Only a first part goes on a stand (machine_step_id 2): a case, never a core or the engine.
    assert.deepEqual(buildChoices(stand, pack({ fuelmaker_case: 1, fuelmaker_core: 1, blockmaker_engine: 2, metalmaker_mechanism: 1 })).map((c) => c.classTsid).sort(), ['fuelmaker_case', 'metalmaker_mechanism']);
    const all = { fuelmaker_case: 1, fuelmaker_core: 1, blockmaker_engine: 1 };
    const card = placedMachineVerbs(stand, { ...base, upgrades: ['engineering_assemble_machine'], count: pack(all) });
    assert.equal(verb(card, 'machine_assemble:fuelmaker').label, 'Assemble a Fuelmaker');
    assert.equal(verb(card, 'machine_assemble:fuelmaker').tooltip, 'Assemble a Fuelmaker');
    assert.equal(verb(card, 'machine_assemble:metalmaker'), undefined, 'not without all its parts (machine_stand.js 196-201)');
  });

  it('a machine part way built: Place takes only the next part; a loose part: Install, 20 / 10 / 15 energy by step', () => {
    const two = { ...fuel, step: 2 };
    const verbs = placedMachineVerbs(two, { ...base, count: pack({ fuelmaker_core: 1 }) });
    const place = verb(verbs, 'machine_place_part');
    assert.equal(place.label, 'Place');
    assert.equal(place.tooltip, 'Place the next part of this machine');
    assert.equal(place.picker, 'place_part');
    assert.equal(place.enabled, true);
    assert.deepEqual(buildChoices(two, pack({ fuelmaker_core: 1, blockmaker_engine: 1, fuelmaker_case: 1 })).map((c) => c.classTsid), ['fuelmaker_core'], 'getNextPartClass alone');
    assert.equal(verb(placedMachineVerbs(two, { ...base, count: pack({ blockmaker_engine: 1 }) }), 'machine_place_part').reason, "You don't have the next part.");
    assert.ok(ids(verbs).includes('machine_disassemble'), 'it still comes apart (fuelmaker.js 296)');
    for (const [step, cost] of [[2, 20], [3, 10], [4, 15]]) {
      const install = verb(placedMachineVerbs({ ...fuel, step, loose: true }, base), 'machine_install');
      assert.equal(install.tooltip, `Install the current machine part. Costs ${cost} energy`);
      assert.equal(install.durationMs, 2000);
    }
    assert.deepEqual(ids(placedMachineVerbs({ ...fuel, step: 3, loose: true }, base)).sort(), ['machine_install', 'machine_part_pickup']);
    assert.equal(verb(placedMachineVerbs({ ...fuel, loose: true }, { ...base, upgrades: ['engineering_reduce_time'] }), 'machine_install').durationMs, 1000);
    assert.equal(verb(placedMachineVerbs({ ...fuel, loose: true }, { ...base, energy: 15 }), 'machine_install').reason, "You don't have enough energy to do that!");
  });

  it('the folded stand: Assemble (20 energy, 5 s) and Pick up', () => {
    const folded = { ...stand, step: 0 };
    const verbs = placedMachineVerbs(folded, base);
    assert.deepEqual(ids(verbs).sort(), ['machine_part_pickup', 'machine_stand_assemble']);
    const a = verb(verbs, 'machine_stand_assemble');
    assert.equal(a.tooltip, 'Assemble into a Machine Stand. Requires 20 energy');
    assert.equal(a.durationMs, 5000);
    assert.equal(verb(placedMachineVerbs(folded, { ...base, energy: 20 }), 'machine_stand_assemble').reason, "You don't have enough energy!");
  });

  it('a visitor gets none of them', () => {
    for (const row of [stand, { ...stand, step: 0 }, { ...fuel, step: 2 }, { ...fuel, step: 3, loose: true }]) {
      assert.deepEqual(placedMachineVerbs(row, { ...base, mayTake: false, count: pack({ fuelmaker_case: 1, fuelmaker_core: 1 }) }), []);
    }
  });

  it('a part out of order, or for another machine, is refused with the part\'s own words', () => {
    const two = { ...fuel, step: 2 };
    assert.deepEqual(buildAct(two, 'add', 'blockmaker_engine'), { ok: false, why: 'order', text: NOT_NEEDED });
    assert.deepEqual(buildAct(two, 'add', 'metalmaker_tooler'), { ok: false, why: 'fit', text: NOT_NEEDED });
    assert.deepEqual(buildAct(stand, 'add', 'fuelmaker_core'), { ok: false, why: 'order', text: NOT_NEEDED });
    assert.deepEqual(buildAct(stand, 'add', 'still'), { ok: false, why: 'fit', text: NOT_NEEDED });
    assert.equal(buildAct({ ...two, loose: true }, 'add', 'fuelmaker_core').ok, false, 'not while a part sits loose (fuelmaker.js:131)');
    assert.equal(HOME_MACHINE_TEXT.notNeeded, NOT_NEEDED);
  });

  it('stand to machine, part by part: the stand becomes the machine with a quarter tank; the last install assembles it', () => {
    let row = { ...stand, contents: {} };
    const spent = [];
    let energy = 0;
    let done = '';
    for (const [v, part] of [['add', 'fuelmaker_case'], ['install'], ['add', 'fuelmaker_core'], ['install'], ['add', 'blockmaker_engine'], ['install']]) {
      const r = buildAct(row, v, part, { actor: 'you' });
      assert.equal(r.ok, true, `${v} ${part || ''} on ${row.classTsid}@${row.step}${row.loose ? 'L' : ''}`);
      spent.push(...Object.keys(r.spend));
      energy += r.energy;
      if (r.done) done = r.done;
      row = r.row;
      if (v === 'add' && part === 'fuelmaker_case') assert.deepEqual([row.classTsid, row.step, row.loose, row.fuel], ['fuelmaker', 2, true, 50], 'onCreate: max_fuel / 4');
    }
    assert.deepEqual(spent, ['fuelmaker_case', 'fuelmaker_core', 'blockmaker_engine']);
    assert.equal(energy, 20 + 10 + 15);
    assert.equal(done, 'fuelmaker');
    assert.deepEqual([row.classTsid, row.step, row.loose], ['fuelmaker', 4, false]);
    // A loosened part goes back on with Install alone.
    const back = buildAct({ ...row, loose: true }, 'install', '', { actor: 'you' });
    assert.deepEqual([back.ok, back.energy, back.done, back.row.loose], [true, 15, 'fuelmaker', false]);
  });

  it('it counts as assembled (machines_assembled, the Pit Stop\'s first half) only for whoever assembled the stand (fuelmaker.js onAssembled 1268-1282)', () => {
    let row = { ...stand, step: 0, contents: {} };
    row = buildAct(row, 'stand_assemble', '', { actor: 'you' }).row;
    assert.equal(row.assembler, 'you');
    for (const [v, part] of [['add', 'fuelmaker_case'], ['install'], ['add', 'fuelmaker_core'], ['install'], ['add', 'blockmaker_engine']]) row = buildAct(row, v, part, { actor: 'you' }).row;
    assert.equal(buildAct(row, 'install', '', { actor: 'you' }).counts, true);
    assert.equal(buildAct(row, 'install', '', { actor: 'someone' }).counts, false, 'another player\'s install drops the assembler (fuelmaker.js 270-273)');
    // The stand pitstopk's take-apart leaves standing has no assembler: rebuilt on it, no count.
    let left = { ...stand, contents: {} };
    for (const [v, part] of [['add', 'fuelmaker_case'], ['install'], ['add', 'fuelmaker_core'], ['install'], ['add', 'blockmaker_engine']]) left = buildAct(left, v, part, { actor: 'you' }).row;
    assert.equal(buildAct(left, 'install', '', { actor: 'you' }).counts, false);
    // Master Assembler: autoAssemble makes you the assembler (machine_stand.js 760-768).
    const full = buildAct({ ...stand, contents: {} }, 'assemble_full', 'fuelmaker', { actor: 'you' });
    assert.deepEqual([full.ok, full.row.classTsid, full.row.step, full.energy, full.counts], [true, 'fuelmaker', 4, 0, true]);
    assert.deepEqual(full.spend, { fuelmaker_case: 1, fuelmaker_core: 1, blockmaker_engine: 1 });
    assert.equal(buildAct({ ...stand, step: 0 }, 'assemble_full', 'fuelmaker').ok, false, '"The Machine Stand must be assembled"');
  });
});

describe('solo through the real features, in the house', () => {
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
      pc: { energy: 500, level: 20, imaginationUpgrades: [] },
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

  const here = () => s.state().machines[0];
  const shape = () => `${here().classTsid}@${here().step}${here().loose ? 'L' : ''}`;

  it('a part taken off goes back on where it stands: Place, then Install; an out-of-order part is refused', () => {
    addItem(engine.inv, 'fuelmaker', 1);
    assert.equal(s.placeAt('fuelmaker', 500), true);
    const tank = here().fuel;
    assert.equal(s.act(0, 'machine_disassemble'), true);
    assert.equal(s.act(0, 'machine_part_pickup'), true);
    assert.equal(countItem(engine.inv, 'blockmaker_engine'), 1);
    assert.equal(shape(), 'fuelmaker@3');
    assert.ok(s.act(0).includes('machine_place_part'), s.act(0).join(','));
    // The case is not the next part: refused, nothing changes.
    addItem(engine.inv, 'fuelmaker_case', 1);
    const energy = engine.pc.energy;
    s.act(0, 'place_part:fuelmaker_case');
    assert.equal(shape(), 'fuelmaker@3');
    assert.equal(countItem(engine.inv, 'fuelmaker_case'), 1);
    assert.equal(s.state().last, 'no:add:order');
    // The engine is.
    assert.equal(s.act(0, 'place_part:blockmaker_engine'), true);
    assert.equal(shape(), 'fuelmaker@4L');
    assert.equal(countItem(engine.inv, 'blockmaker_engine'), 0);
    assert.deepEqual(s.act(0).sort(), ['machine_install', 'machine_part_pickup']);
    assert.equal(s.act(0, 'machine_install'), true);
    assert.equal(shape(), 'fuelmaker@4');
    assert.equal(engine.pc.energy, energy - 15, 'getEnergyCost at step 4');
    assert.equal(here().fuel, tank, 'the same machine, its tank kept');
    assert.ok(s.act(0).some((v) => v.startsWith('use')), 'whole and working again');
    assert.ok(!events.includes('machines_assembled:fuelmaker'), 'not counted: no stand was assembled');
  });

  it('down to the folded stand and back: Assemble the stand, add every part, and the Pit Stop counts as Glitch did', () => {
    assert.equal(s.act(0, 'machine_disassemble_full'), 'no such verb', 'no Master Exploder');
    for (let i = 0; i < 3; i++) {
      assert.equal(s.act(0, 'machine_disassemble'), true);
      assert.equal(s.act(0, 'machine_part_pickup'), true);
    }
    assert.equal(shape(), 'machine_stand@1');
    assert.equal(s.act(0, 'machine_disassemble'), true);
    assert.equal(shape(), 'machine_stand@0');
    assert.equal(s.act(0, 'machine_stand_assemble'), true);
    assert.equal(shape(), 'machine_stand@1');
    const before = events.length;
    assert.equal(s.act(0, 'add_component:fuelmaker_case'), true);
    assert.equal(shape(), 'fuelmaker@2L');
    assert.equal(here().fuel, 50);
    for (const step of ['machine_install', 'place_part:fuelmaker_core', 'machine_install', 'place_part:blockmaker_engine', 'machine_install']) assert.equal(s.act(0, step), true, step);
    assert.equal(shape(), 'fuelmaker@4');
    assert.deepEqual(events.slice(before), ['machines_assembled:fuelmaker']);
    const r = getQuestProgress(engine.questState, PIT).requirements.find((q) => q.name === FLAG);
    assert.equal(r.armed, ARMED_STEPS[FLAG], 'the Pit Stop\'s first half');
    assert.equal(countItem(engine.inv, 'fuelmaker_case') + countItem(engine.inv, 'fuelmaker_core'), 1, 'one spare case, the rest on the machine');
  });

  it('the save keeps the stand\'s assembler and how far it is built', () => {
    const out = homeMachinesFeature.save();
    assert.deepEqual(out.machines.map((r) => [r.classTsid, r.step ?? 4, Boolean(r.loose), r.assembler]), [['fuelmaker', 4, false, 'you']]);
  });
});

describe('online: a key-holder puts a part back; the site takes it from the ledger', () => {
  const saved = {};
  const OWNER = 9;
  let engine;
  let handlers;
  let sent;
  let row = { id: ID, class: 'fuelmaker', place: 'house', rx: 400, fuel: 80, step: 3 };
  const wait = (ms = 5) => new Promise((r) => setTimeout(r, ms));

  before(() => {
    for (const k of ['document', 'fetch', 'GRODDLE_MP_BOOT', 'groddleHomeMachines', 'PIXI']) saved[k] = globalThis[k];
    globalThis.document = { baseURI: 'https://groddle.localhost/', createElement: (t) => new FakeEl(t), body: new FakeEl('body'), head: new FakeEl('head'), getElementById: () => null, querySelector: () => null };
    globalThis.GRODDLE_MP_BOOT = { nonce: 'abcdef0123' };
    globalThis.PIXI = fakePixi;
    globalThis.fetch = (url) => {
      const path = String(url).replace('https://groddle.localhost/wp-json/groddle/v1/', '');
      const body = path.startsWith(`homes/${OWNER}/machines`) ? { now: Date.now(), name: 'Owner', mayTake: true, machines: [row] } : { placed: [], taken: [] };
      return Promise.resolve({ status: 200, ok: true, headers: { get: () => null }, json: async () => body });
    };
    handlers = {};
    sent = [];
    const client = { state: 'online', me: { id: 5, name: 'Bo' }, on(kind, fn) { handlers[kind] = fn; return () => {}; }, send(kind, payload) { sent.push({ kind, ...payload }); return true; } };
    engine = {
      mode: 'multiplayer', started: true, PIXI: { Sprite: Display, Graphics: Display },
      entityLayer: new Display(), streetTsid: `MPH_${OWNER}_IN`, platforms: [],
      inv: { blockmaker_engine: 1 }, toolState: createToolConditionState(), questState: createQuestState(),
      pc: { energy: 500, level: 20, imaginationUpgrades: [] },
      learnedSkills: ['engineering_1', 'fuelmaking_1'],
      query: (hook) => (hook === 'realtimeClient' ? client : null),
      param: () => null, transientInstance: () => false, acting: () => false,
      homeContext: () => ({ inHome: false }), setData() {}, toast() {}, save() {}, refreshPack() {}, pushActivity() {}, updateHud() {}, playSound() {},
      register: (t) => t, unregister() {}, achievement() {},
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

  it('Place sends the part to the site; its receipt takes it from the pack once; Install follows', async () => {
    homeMachinesFeature.onStreetClear(engine);
    homeMachinesFeature._reset();
    homeMachinesFeature.onTick(16, Date.now(), engine);
    await wait();
    homeMachinesFeature.onTick(16, Date.now(), engine);
    const s = globalThis.groddleHomeMachines;
    assert.ok(s.act(0).includes('machine_place_part'), s.act(0).join(','));
    assert.equal(s.act(0, 'place_part:blockmaker_engine'), true);
    let ask = sent.at(-1);
    assert.deepEqual([ask.kind, ask.verb, ask.id, ask.class], ['home_machine', 'add', ID, 'blockmaker_engine']);
    const receipt = { op: 'hm-00000000000000e3', gave: { items: [{ c: 'blockmaker_engine', n: 1 }], currants: 0 } };
    handlers['msg:home_machine_done']({ req: ask.req, status: 'settled', verb: 'add', owner: OWNER, now: Date.now(), machine: { ...row, step: 4, loose: true }, receipt });
    assert.equal(countItem(engine.inv, 'blockmaker_engine'), 0, 'the part left the pack by the site\'s receipt');
    handlers['msg:home_machine_done']({ req: ask.req, status: 'settled', verb: 'add', owner: OWNER, now: Date.now(), machine: { ...row, step: 4, loose: true }, receipt });
    assert.equal(countItem(engine.inv, 'blockmaker_engine'), 0);
    assert.equal(s.state().machines[0].loose, true);
    assert.equal(s.act(0, 'machine_install'), true);
    ask = sent.at(-1);
    assert.deepEqual([ask.verb, ask.id], ['install', ID]);
    handlers['msg:home_machine_done']({ req: ask.req, status: 'settled', verb: 'install', owner: OWNER, now: Date.now(), machine: { ...row, step: 4, loose: false } });
    assert.equal(engine.pc.energy, 485, 'getEnergyCost at step 4, paid when the site settled it');
  });
});

const skipSite = !HAS_SITE ? 'no groddle-afternoon-site checkout' : !HAS_PHP ? 'no php' : false;
describe('the site puts parts back the same way (src/HomeMachines.php buildStep)', { skip: skipSite }, () => {
  const php = (body) => JSON.parse(execFileSync(PHP, ['-r', `foreach (["HomePool", "HomeKinds", "HomeMachines"] as $c) require ${JSON.stringify(SITE_DIR)} . "/src/$c.php"; use Groddle\\Minn\\HomeMachines as H; $R = H::rules(); ${body}`], { encoding: 'utf8' }));
  const stand = `["id"=>"${ID}","owner"=>7,"class"=>"machine_stand","rx"=>0,"fuel"=>0,"music"=>true,"job"=>null,"contents"=>[],"status"=>"placed","taken_op"=>null,"taker"=>null,"step"=>0,"loose"=>false,"assembler"=>null]`;

  it('buildStep walks the same states as the game\'s buildAct, spends the same parts, counts for the same player', () => {
    const out = php(`$r = ${stand}; $spent = []; $seen = []; $counts = []; foreach ([["stand_assemble",""],["add","fuelmaker_case"],["install",""],["add","fuelmaker_core"],["install",""],["add","blockmaker_engine"],["install",""]] as [$v, $p]) { $s = H::buildStep($R, $r, $v, $p, 7); if (isset($s["why"])) { $seen[] = "refused:" . $s["why"]; break; } $r = $s["row"]; $spent = array_merge($spent, array_keys($s["spend"])); $seen[] = $r["class"] . "@" . $r["step"] . ($r["loose"] ? "L" : ""); $counts[] = $s["counts"]; } echo json_encode([$spent, $seen, $counts, $r["fuel"]]);`);
    assert.deepEqual(out[0], ['fuelmaker_case', 'fuelmaker_core', 'blockmaker_engine']);
    assert.deepEqual(out[1], ['machine_stand@1', 'fuelmaker@2L', 'fuelmaker@2', 'fuelmaker@3L', 'fuelmaker@3', 'fuelmaker@4L', 'fuelmaker@4']);
    assert.deepEqual(out[2], [false, false, false, false, false, false, true]);
    assert.equal(out[3], 50);
  });

  it('refuses a part out of order and a part that does not fit, with the part\'s own words', () => {
    const at = `$r = ${stand}; $r["class"] = "fuelmaker"; $r["step"] = 2;`;
    assert.deepEqual(php(`${at} echo json_encode(H::buildStep($R, $r, "add", "blockmaker_engine", 7));`), { why: 'order', text: NOT_NEEDED });
    assert.deepEqual(php(`${at} echo json_encode(H::buildStep($R, $r, "add", "metalmaker_tooler", 7));`), { why: 'fit', text: NOT_NEEDED });
    assert.deepEqual(php(`$r = ${stand}; $r["step"] = 1; echo json_encode(H::buildStep($R, $r, "add", "fuelmaker_core", 7));`), { why: 'order', text: NOT_NEEDED });
    assert.equal(php(`$r = ${stand}; $r["step"] = 1; echo json_encode(H::buildStep($R, $r, "assemble_full", "fuelmaker", 7)["counts"]);`), true);
  });
});
