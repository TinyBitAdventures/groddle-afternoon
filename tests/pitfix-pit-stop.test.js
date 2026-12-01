/**
 * #781 follow-up (lane pitfix): a player with Machine Shop Pit Stop took a placed Fuelmaker apart,
 * rebuilt it on the stand the take-apart left standing, took it apart again, and the quest stayed at
 * 0/1 with nothing saying why.
 *
 * What Glitch did (glitch-GameServerJS): the run's record (machine_data) is made in one place,
 * onAssemblyStart (quests/engineering_assemble_machine.js 72-76), called only from the stand's own
 * onAssembled (items/machine_stand.js 797-801), which only the stand's Assemble verb calls (652-740),
 * and that verb is hidden on a stand already standing (665). The stand a take-apart leaves is made
 * standing (fuelmaker.js 907-908). A machine's onAssembled (fuelmaker.js 1268-1275) only marks a run
 * already started (quest 65-70). So Glitch needed a folded stand stood up again; a rebuild on the
 * leftover stand counted for nobody. The remake keeps that and now says so: the quest log hint names
 * the order, and a machine finished on a left-standing stand during the quest says why it did not count.
 * Placing one part on a stand and picking it up still counts nothing.
 * Austin 2026-11-29: the run completes as in Glitch, when the stand is folded at the end
 * (machine_stand.js 496-501 and 804-809 onDisassembled), not when the last part comes off.
 * Run: node --test tests/pitfix-pit-stop.test.js
 */
import assert from 'node:assert/strict';
import { after, before, describe, it } from 'node:test';
import { join } from 'node:path';

import { loadContentCatalogsFromDir, resetContentCatalogs } from '../public/js/content-catalogs.js?v=b4cdcc48';
import { createQuestState, getQuestProgress } from '../public/js/quests.js?v=4ad34914';
import { acceptOffer, routeQuestEvent } from '../public/js/quest-offers.js?v=7c1955bd';
import { ARMED_STEPS } from '../public/js/quest-armed.js?v=08dee976';
import { PIT_STOP_HINT, PIT_STOP_NOT_COUNTED } from '../public/js/machine-rooms.js?v=4726ccbb';
import { supplyFeature } from '../public/js/features/supply-feature.js?v=f70cdee3';
import { homeMachinesFeature } from '../public/js/features/home-machines-feature.js?v=f9d68514';
import { homesFeature } from '../public/js/features/homes-feature.js?v=621522b8';
import { addItem } from '../public/js/inventory.js?v=3be7988a';
import { createToolConditionState } from '../public/js/tools.js?v=e147c237';
import { Display, FakeEl, fakePixi } from './fake-scene.js';

const PIT = 'engineering_assemble_machine';
const FLAG = 'machine_shop_pit_stop_complete';

describe('#781 pitfix: the leftover stand, solo, in the house', () => {
  const saved = {};
  const realState = homesFeature._state;
  let engine;
  let s;
  const events = [];
  const said = [];

  before(async () => {
    resetContentCatalogs();
    await loadContentCatalogsFromDir(join(import.meta.dirname, '..', 'public', 'assets', 'content'));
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
      pc: { energy: 2000, level: 20, imaginationUpgrades: [] },
      learnedSkills: ['engineering_1', 'fuelmaking_1'],
      player: { x: 0, y: 570 },
      query: (hook, ...args) => (typeof supplyFeature[hook] === 'function' ? supplyFeature[hook](...args) : null),
      param: () => null, transientInstance: () => false, acting: () => false,
      homeContext: () => ({ inHome: true, owned: true }), setData() {}, save() {}, refreshPack() {}, updateHud() {}, playSound() {},
      toast(text) { said.push(text); },
      pushActivity(text) { said.push(text); },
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
  const row = () => getQuestProgress(engine.questState, PIT).requirements.find((r) => r.name === FLAG);
  const takeApart = () => {
    for (let i = 0; i < 3; i++) {
      assert.equal(s.act(0, 'machine_disassemble'), true);
      assert.equal(s.act(0, 'machine_part_pickup'), true);
    }
    assert.equal(shape(), 'machine_stand@1');
  };
  const build = (first) => {
    assert.equal(s.act(0, first), true, first);
    for (const step of ['machine_install', 'place_part:fuelmaker_core', 'machine_install', 'place_part:blockmaker_engine', 'machine_install']) assert.equal(s.act(0, step), true, step);
    assert.equal(shape(), 'fuelmaker@4');
  };

  it('the hint says what to do, in the verbs\' names', () => {
    assert.match(PIT_STOP_HINT, /^Fold the stand with Disassemble and set it up again with Assemble\. Build a machine on it, take it apart, then fold the stand with Disassemble to finish/);
    assert.doesNotMatch(PIT_STOP_HINT + PIT_STOP_NOT_COUNTED, /—|–/);
  });

  it('take apart, rebuild on the stand left standing, take apart: 0/1 as Glitch, and the player is told why', () => {
    addItem(engine.inv, 'fuelmaker', 1);
    assert.equal(s.placeAt('fuelmaker', 500), true);
    takeApart();
    said.length = 0;
    build('add_component:fuelmaker_case');
    assert.ok(!events.includes('machines_assembled:fuelmaker'), 'no stand was stood up: no run (onAssemblyStart never ran)');
    assert.ok(said.includes(PIT_STOP_NOT_COUNTED), `said: ${said.join(' | ')}`);
    takeApart();
    assert.equal(row().current, 0);
    assert.equal(row().armed, undefined);
  });

  it('one part on the leftover stand, picked up again: nothing counts, nothing armed', () => {
    const before = events.length;
    assert.equal(s.act(0, 'add_component:fuelmaker_case'), true);
    assert.equal(shape(), 'fuelmaker@2L');
    assert.equal(s.act(0, 'machine_part_pickup'), true);
    assert.equal(shape(), 'machine_stand@1');
    assert.deepEqual(events.slice(before), []);
    assert.equal(row().current, 0);
    assert.equal(row().armed, undefined);
  });

  it('fold the stand with Disassemble, Assemble it, build, take apart, fold it again: counts once, at the fold, with no "why" line', () => {
    assert.equal(s.act(0, 'machine_disassemble'), true);
    assert.equal(shape(), 'machine_stand@0');
    assert.equal(row().current, 0, 'a fold before any assembly in the run counts nothing');
    assert.equal(s.act(0, 'machine_stand_assemble'), true);
    said.length = 0;
    build('add_component:fuelmaker_case');
    assert.equal(row().armed, ARMED_STEPS[FLAG]);
    assert.ok(!said.includes(PIT_STOP_NOT_COUNTED));
    takeApart();
    // Austin 2026-11-29: as Glitch, the last part off is not the end (machine_stand.js 804-809).
    assert.equal(row().current, 0, 'not when the last part comes off');
    assert.equal(s.act(0, 'machine_disassemble'), true);
    assert.equal(shape(), 'machine_stand@0');
    assert.equal(row().current, 1, 'the fold at the end completes it');
    assert.equal(events.filter((e) => e === 'machines_assembled:fuelmaker').length, 1);
  });
});
