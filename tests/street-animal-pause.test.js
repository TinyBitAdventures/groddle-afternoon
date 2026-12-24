/**
 * Slow-connection street-animal pause & snap fix (Explainer Round 5 Call 4, Option A):
 *
 * When a timed verb completes on a shared street animal, game.js clears currentAction right before
 * executeVerb() asks streetObjectsFeature. On a slow connection, the animal must stay paused
 * locally (game.js Piggies/Chickens/Butterflies and animal-husbandry-feature Batterflies),
 * waitAtCreature must keep sending wait heartbeats preserving w.stop, and obj_act must carry `at`
 * so the server rewinds and holds from where this screen paused the animal instead of snapping.
 */
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, it } from 'node:test';

import { actMessage } from '../public/js/street-objects.js?v=42108353';
import { pathTime } from '../public/js/street-creatures.js?v=ff732bf7';
import { GAME_EPOCH_MS } from '../public/js/game-day.js?v=6b6d7d80';
import { streetObjectsFeature } from '../public/js/features/street-objects-feature.js?v=11633877';

const root = join(import.meta.dirname, '..');
const read = (rel) => readFileSync(join(root, rel), 'utf8');

function rig({ seasonOn = true } = {}) {
  const sent = [];
  const listeners = new Map();
  const client = {
    state: 'online',
    wanted: 'GSTREET',
    street: 'GSTREET',
    me: { id: 7 },
    answerWaitMs: 6000,
    on(type, fn) {
      if (!listeners.has(type)) listeners.set(type, []);
      listeners.get(type).push(fn);
      return () => {};
    },
    send(kind, payload = {}) {
      sent.push({ t: kind, ...payload });
      return true;
    },
    emit(type, detail) {
      for (const fn of listeners.get(type) || []) fn(detail);
    },
  };
  const sprite = (x, y) => ({ x, y, baseX: x, range: 100, vx: 0.5, baseScale: 1, scale: { x: 1, y: 1 }, destroyed: false });
  const pig = { classId: 'npc_piggy', label: 'Piggy', animalKey: 'GSTREET:npc_piggy:0', state: { mood: 2, hunger: 1, hasBeenPetted: 1 }, sprite: sprite(400, 800) };
  const chicken = { classId: 'npc_chicken', label: 'Chicken', classIndex: 1, state: {}, sprite: sprite(500, 800) };
  const butterfly = { classId: 'npc_butterfly', label: 'Butterfly', classIndex: 2, airborne: true, state: { massagedToday: 1 }, sprite: { ...sprite(300, 600), _ambient: true } };
  const batterfly = { classId: 'npc_batterfly', featureId: 'animal-husbandry', husbandryKey: 'batterfly:0', state: {}, sprite: { ...sprite(700, 400), _home: { kind: 'batterfly', seed: 1, worldW: 2000, groundY: 550 } } };
  let targetAt = null;
  const calls = [];
  const engine = {
    mode: 'multiplayer',
    started: true,
    streetTsid: 'GSTREET',
    worldW: 3000,
    inv: { chicken_egg: 1, grain: 20, potato: 3, turkey_tailfan: 1, butterfly_lotion: 1 },
    pc: { energy: 200, imaginationUpgrades: [] },
    learnedSkills: ['animalkinship_6', 'animalhusbandry_1'],
    toolState: null,
    interactables: [pig, chicken, butterfly, batterfly],
    data: {},
    toasts: [],
    activeBuffIds: () => [],
    interactionTarget: () => targetAt,
    placement(key) {
      if (key === 'piggies') return [{ x: 400, y: 800 }];
      if (key === 'chickens') return [{ x: 350, y: 800 }, { x: 500, y: 800 }];
      if (key === 'butterflies') return [{ x: 900, y: 800 }, { x: 1200, y: 800 }];
      if (key === 'flyingButterflies') return [{ x: 300, y: 690 }];
      return [];
    },
    setData(k, v) { this.data[k] = String(v); },
    toast(line) { this.toasts.push(line); },
    pushActivity() {},
    playSound() {},
    say() {},
    query(hook, arg) {
      if (hook === 'realtimeClient') return client;
      if (hook === 'seasonOn' && arg === 'pot_luck_day') return seasonOn;
      if (hook === 'streetResourceNodes') return [];
      return null;
    },
    executeVerb(target, verbId) {
      calls.push([target.classId, verbId, streetObjectsFeature.sharedVerbGrant(target, verbId)]);
    },
  };
  streetObjectsFeature._reset();
  streetObjectsFeature.onTick(16, 0, engine);
  client.emit('roster', { street: 'GSTREET', players: [] });
  return { engine, client, sent, calls, pig, chicken, butterfly, batterfly, setAt: (t) => { targetAt = t; } };
}

function snap(now, extra = {}) {
  return {
    t: 'objs',
    street: 'GSTREET',
    snap: true,
    creatures: true,
    pigpaths: true,
    animals: ['batterfly:0', 'butterfly:2', 'chicken:1'],
    guano: now - 10_000,
    spots: { 'batterfly:0': [700, 800] },
    now,
    objs: [
      { id: 'pig:0', mood: 2, hunger: 1, petted: true, daily: true, croak: false, in: 1000, lag: 1000, hold: 0 },
      { id: 'chicken:1', lag: 2000, hold: 0 },
      { id: 'butterfly:2', lag: 1500, hold: 0 },
      { id: 'batterfly:0', lag: 500, hold: 0, food: 0, guano: 1, piles: [[700, 1, now - 5000]] },
    ],
    ...extra,
  };
}

describe('actMessage carries `at` on all animal verbs', () => {
  it('includes `at` on creature, pig, and walker verbs and omits it on non-animal verbs', () => {
    const animalVerbs = [
      'wait', 'squeeze', 'massage', 'milk', 'incubate', 'feed', 'pet', 'nibble',
      'dress', 'name', 'flatter', 'hug', 'insult', 'pinch',
    ];
    for (const verb of animalVerbs) {
      const msg = actMessage({ req: 1, id: 'chicken:0', verb, at: 1_800_000_000_000, name: verb === 'name' ? 'Cluck' : '' });
      assert.equal(msg.at, 1_800_000_000_000, `${verb} must include at`);
    }
    for (const verb of ['mine', 'harvest', 'water', 'pickup', 'eat', 'poison', 'trigger']) {
      const msg = actMessage({ req: 1, id: 'rock:0', verb, at: 1_800_000_000_000 });
      assert.equal(msg.at, undefined, `${verb} must not include at`);
    }
    assert.equal(actMessage({ req: 1, id: 'chicken:0', verb: 'squeeze', at: 0 }).at, undefined);
    assert.equal(actMessage({ req: 1, id: 'chicken:0', verb: 'squeeze', at: -5 }).at, undefined);
  });
});

describe('slow-connection street-animal pause & wait heartbeats while obj_act is in flight', () => {
  it('keeps a Chicken paused locally and preserves w.stop heartbeats across a slow squeeze round trip', (t) => {
    t.mock.timers.enable({ apis: ['Date'], now: 1_800_000_000_000 });
    const r = rig();
    r.client.emit('msg:objs', snap(Date.now()));
    streetObjectsFeature.onTick(16, 0, r.engine);

    // 1. Player opens menu on Chicken -> screen stops it at `stopped`.
    r.setAt(r.chicken);
    const stopped = Date.now() - 2000;
    streetObjectsFeature.onTick(16, 0, r.engine);
    const waits = () => r.sent.filter((m) => m.t === 'obj_act' && m.verb === 'wait' && m.id === 'chicken:1');
    assert.deepEqual(waits().map((m) => m.at), [stopped]);

    // 2. Timed verb finishes: game.js sets currentAction = null (interactionTarget() -> null)
    //    right before executeVerb() calls streetObjectsFeature.runVerbOverride().
    t.mock.timers.tick(500);
    r.setAt(null);
    assert.equal(streetObjectsFeature.runVerbOverride(r.chicken, 'squeeze', r.engine), true);
    const squeezeAct = r.sent.at(-1);
    assert.equal(squeezeAct.verb, 'squeeze');
    assert.equal(squeezeAct.at, stopped, 'obj_act carries w.stop from waitSent');

    // 3. While obj_act is in flight (even 2+ seconds on a slow connection):
    //    sharedAnimalPending stays true for both target and sprite, AND waitAtCreature keeps
    //    sending wait heartbeats with the SAME w.stop instead of deleting waitSent.
    assert.equal(streetObjectsFeature.sharedAnimalPending(r.chicken, r.engine), true);
    assert.equal(streetObjectsFeature.sharedAnimalPending(r.chicken.sprite, r.engine), true);
    assert.equal(streetObjectsFeature.sharedAnimalPending(r.pig, r.engine), null);

    t.mock.timers.tick(300); // 800ms since first wait -> second wait fires
    streetObjectsFeature.onTick(16, 0, r.engine);
    assert.equal(waits().length, 2);
    assert.equal(waits().at(-1).at, stopped, 'wait heartbeat preserves original w.stop');

    t.mock.timers.tick(700); // 1500ms since first wait -> third wait fires
    streetObjectsFeature.onTick(16, 0, r.engine);
    assert.equal(waits().length, 3);
    assert.equal(waits().at(-1).at, stopped);
    assert.equal(streetObjectsFeature.sharedAnimalPending(r.chicken.sprite, r.engine), true);

    // 4. Slow obj_ok finally arrives: server rewound to `stopped` and held for 2500 ms.
    const srvNow = Date.now();
    const lag = srvNow - stopped + 2500;
    r.client.emit('msg:obj_ok', {
      t: 'obj_ok',
      req: squeezeAct.req,
      id: 'chicken:1',
      verb: 'squeeze',
      now: srvNow,
      roll: 0.2,
      success: true,
      before: { id: 'chicken:1', lag: 2000, hold: 0 },
      obj: { id: 'chicken:1', lag, hold: 2500, sq: 1 },
    });
    assert.equal(streetObjectsFeature.sharedAnimalPending(r.chicken, r.engine), null);
    assert.equal(streetObjectsFeature.sharedAnimalPending(r.chicken.sprite, r.engine), null);
    assert.equal(pathTime(r.chicken.sharedPath, Date.now(), 0), stopped - GAME_EPOCH_MS, 'zero snap on obj_ok');

    // 5. After obj_ok, wait heartbeats stop and waitSent is cleared.
    t.mock.timers.tick(1000);
    streetObjectsFeature.onTick(16, 0, r.engine);
    assert.equal(waits().length, 3, 'no more waits after obj_ok');
  });

  it('sends `at` and stays paused for Piggy (pet/nibble/feed), Butterfly (massage/milk), Batterfly (feed), Chicken (incubate/dress), and naming', (t) => {
    t.mock.timers.enable({ apis: ['Date'], now: 1_800_000_000_000 });
    const r = rig();
    r.client.emit('msg:objs', snap(Date.now()));
    streetObjectsFeature.onTick(16, 0, r.engine);

    const cases = [
      { target: r.pig, id: 'pig:0', verbId: 'pet', wire: 'pet', lag: 1000 },
      { target: r.pig, id: 'pig:0', verbId: 'nibble', wire: 'nibble', lag: 1000 },
      { target: r.pig, id: 'pig:0', verbId: 'feed:potato:1', wire: 'feed', lag: 1000 },
      { target: r.butterfly, id: 'butterfly:2', verbId: 'massage', wire: 'massage', lag: 1500 },
      { target: r.butterfly, id: 'butterfly:2', verbId: 'milk', wire: 'milk', lag: 1500 },
      { target: r.batterfly, id: 'batterfly:0', verbId: 'feed:grain:5', wire: 'feed', lag: 500 },
      { target: r.chicken, id: 'chicken:1', verbId: 'incubate:chicken_egg', wire: 'incubate', lag: 2000 },
      { target: r.chicken, id: 'chicken:1', verbId: 'potluck:dress:turkey_tailfan', wire: 'dress', lag: 2000 },
    ];

    for (const c of cases) {
      t.mock.timers.tick(1000);
      r.setAt(c.target);
      streetObjectsFeature.onTick(16, 0, r.engine);
      const stopped = Date.now() - c.lag;
      r.setAt(null);
      assert.equal(streetObjectsFeature.runVerbOverride(c.target, c.verbId, r.engine), true, c.verbId);
      const act = r.sent.at(-1);
      assert.equal(act.verb, c.wire, c.verbId);
      assert.equal(act.at, stopped, `${c.verbId} carries w.stop`);
      assert.equal(streetObjectsFeature.sharedAnimalPending(c.target, r.engine), true, `${c.verbId} pauses locally`);
      // Refusal clears pending pause
      r.client.emit('msg:obj_no', { t: 'obj_no', req: act.req, id: c.id, verb: c.wire, code: 'busy', message: 'wait' });
      assert.equal(streetObjectsFeature.sharedAnimalPending(c.target, r.engine), null, `${c.verbId} clears on obj_no`);
      streetObjectsFeature.onTick(16, 0, r.engine);
    }

    // Naming a Piggy via sharedAnimalName also carries `at` and pauses while in flight
    t.mock.timers.tick(1000);
    r.setAt(r.pig);
    streetObjectsFeature.onTick(16, 0, r.engine);
    const stoppedName = Date.now() - 1000;
    r.setAt(null);
    assert.equal(streetObjectsFeature.sharedAnimalName(r.pig, 'Wilbur', r.engine), true);
    const nameAct = r.sent.at(-1);
    assert.equal(nameAct.verb, 'name');
    assert.equal(nameAct.at, stoppedName);
    assert.equal(streetObjectsFeature.sharedAnimalPending(r.pig, r.engine), true);
    r.client.emit('msg:obj_no', { t: 'obj_no', req: nameAct.req, id: 'pig:0', verb: 'name', code: 'named', message: 'no' });
    assert.equal(streetObjectsFeature.sharedAnimalPending(r.pig, r.engine), null);
  });

  it('captures `at` on an instant verb (like drag-drop dress) without a prior wait tick and sends heartbeats', (t) => {
    t.mock.timers.enable({ apis: ['Date'], now: 1_800_000_000_000 });
    const r = rig();
    r.client.emit('msg:objs', snap(Date.now()));
    streetObjectsFeature.onTick(16, 0, r.engine);

    const stopped = Date.now() - 2000;
    assert.equal(streetObjectsFeature.runVerbOverride(r.chicken, 'potluck:dress:turkey_tailfan', r.engine), true);
    const act = r.sent.at(-1);
    assert.equal(act.verb, 'dress');
    assert.equal(act.at, stopped);
    // Next tick sends a wait heartbeat with the exact same stop
    streetObjectsFeature.onTick(16, 0, r.engine);
    const waits = r.sent.filter((m) => m.t === 'obj_act' && m.verb === 'wait' && m.id === 'chicken:1');
    assert.deepEqual(waits.map((m) => m.at), [stopped]);
  });

  it('does not pause a Batterfly for ground Guano pickup, and clears pause on request timeout', (t) => {
    t.mock.timers.enable({ apis: ['Date'], now: 1_800_000_000_000 });
    const r = rig();
    r.client.emit('msg:objs', snap(Date.now()));
    streetObjectsFeature.onTick(16, 0, r.engine);

    assert.equal(streetObjectsFeature.sharedGuanoPick(r.batterfly, r.engine, 700), true);
    assert.equal(streetObjectsFeature.sharedAnimalPending(r.batterfly, r.engine), null, 'ground Guano pickup does not freeze the flying Batterfly');
    r.client.emit('msg:obj_ok', { t: 'obj_ok', req: r.sent.at(-1).req, id: 'batterfly:0', verb: 'pickup', take: 1 });

    // Timeout releases the pause so a dropped packet never freezes an animal forever
    r.setAt(r.chicken);
    streetObjectsFeature.onTick(16, 0, r.engine);
    r.setAt(null);
    streetObjectsFeature.runVerbOverride(r.chicken, 'squeeze', r.engine);
    assert.equal(streetObjectsFeature.sharedAnimalPending(r.chicken, r.engine), true);
    t.mock.timers.tick(7000);
    streetObjectsFeature.onTick(16, 0, r.engine);
    assert.equal(streetObjectsFeature.sharedAnimalPending(r.chicken, r.engine), null);
  });
});

describe('game.js and animal-husbandry-feature.js pause street animals while a verb is in flight', () => {
  it('checks sharedAnimalPending in Piggies, Chickens, Butterflies, and Batterflies loops', () => {
    const game = read('public/game.js');
    const pigLoop = game.slice(game.indexOf('for (const p of piggies) {'), game.indexOf('for (const c of chickens) {'));
    assert.match(pigLoop, /features\.query\('sharedAnimalPending', p, engine\) === true/);

    const chickLoop = game.slice(game.indexOf('for (const c of chickens) {'), game.indexOf('for (const q of quoins) {'));
    assert.match(chickLoop, /features\.query\('sharedAnimalPending', c, engine\) === true/);
    assert.match(chickLoop, /menuTarget\?\.sprite === c \? menuTarget : currentAction\?\.target\?\.sprite === c \? currentAction\.target : c\._chickenTarget/);

    const bfLoop = game.slice(game.indexOf('for (const b of butterflies) {'), game.indexOf('updateLocalCompanions(dt);'));
    assert.match(bfLoop, /features\.query\('sharedAnimalPending', b, engine\) === true/);

    const husbandry = read('public/js/features/animal-husbandry-feature.js');
    const batWait = husbandry.slice(husbandry.indexOf('function batterflyWaits('), husbandry.indexOf('function stepBatterfly('));
    assert.match(batWait, /engine\.query\?\.\('sharedAnimalPending', entity\.target, engine\) === true/);
  });
});
