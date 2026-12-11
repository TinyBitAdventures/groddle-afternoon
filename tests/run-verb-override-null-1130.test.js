/**
 * #1130: online verbs on shared street objects (rocks, peat, Dirt Piles, barnacles, Ice Nubbins, the
 * Paper Tree, street and Wood trees, Piggies, Chickens, Butterflies) ran only on the player's page
 * once the group hall features were on. hall-extras-feature's runVerbOverride answered false for every
 * verb but its own 'hx_pays', and feature-host's first() (game.js features.query) takes any non-null
 * answer as final, so street-objects' runVerbOverride, which asks the server, was never reached.
 *
 * R58: "no opinion" is null. These tests load the real feature list in its order, with the halls on
 * and off, and require that no feature answers a verb or a target it does not own with anything but
 * null/undefined, for runVerbOverride and for every other hook read through query() that two or more
 * features implement. first() itself keeps its meaning: some hooks answer false on purpose for their
 * own targets (door-keys' and spice-stacks' sharedPickup refuse an offline pick-up with false).
 */
import assert from 'node:assert/strict';
import { after, describe, it } from 'node:test';
import { readFileSync, readdirSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';

import { streetObjectsFeature } from '../public/js/features/street-objects-feature.js?v=94b419a4';
import { FEATURES } from '../public/js/features/index.js?v=c673f9e1';
import { createFeatureHost } from '../public/js/feature-host.js?v=2d7ccc8d';
import { hallFeatures, setHallFeatures } from '../public/js/group-hall-lot.js?v=bf0ae0dc';
import { createMineRock } from '../public/js/mining.js?v=4267acf5';
import { createResourceNode } from '../public/js/resource-nodes.js?v=04608277';

const PUBLIC = fileURLToPath(new URL('../public/', import.meta.url));
const HALLS_AT_LOAD = hallFeatures();
after(() => setHallFeatures(HALLS_AT_LOAD));

const FOREIGN_TARGET = () => ({ classId: 'zz_foreign_thing_1130', label: 'Zz', state: {} });
const FOREIGN_VERB = 'zz_foreign_verb_1130';

/** A bare engine: every question answered null, so a feature's own target tests decide. */
function bareEngine(mode) {
  return {
    mode, started: true, streetTsid: 'GZZ1130', inv: {}, pc: { energy: 100, mood: 100 }, interactables: [], learnedSkills: [], data: {},
    query: () => null, toast() {}, say() {}, playSound() {}, pushActivity() {}, setData() {}, busy: () => false, acting: () => false,
  };
}

/** Hooks some caller reads through features.query / engine.query (feature-host first()). */
function queriedHooks() {
  const files = [join(PUBLIC, 'game.js'), ...readdirSync(join(PUBLIC, 'js'), { recursive: true }).filter((f) => f.endsWith('.js')).map((f) => join(PUBLIC, 'js', f))];
  const out = new Set(['runVerbOverride', 'verbOverride']);
  for (const file of files) {
    for (const m of readFileSync(file, 'utf8').matchAll(/\b(?:features|engine|host)\.query\??\.?\(\s*'([A-Za-z]+)'/g)) out.add(m[1]);
  }
  return out;
}

const implementers = (hook) => FEATURES.filter((f) => typeof f[hook] === 'function');

for (const halls of [false, true]) {
  describe(`#1130 halls ${halls ? 'on' : 'off'}: no feature answers false for a verb it does not own`, () => {
    it('runVerbOverride: every feature, a foreign verb on a foreign target, solo and online', () => {
      setHallFeatures(halls);
      const wrong = [];
      for (const mode of ['solo', 'multiplayer']) {
        for (const f of implementers('runVerbOverride')) {
          const out = f.runVerbOverride(FOREIGN_TARGET(), FOREIGN_VERB, bareEngine(mode));
          if (out != null) wrong.push(`${f.id} (${mode}) -> ${JSON.stringify(out)}`);
        }
      }
      assert.ok(implementers('runVerbOverride').length > 30, 'the real feature list loaded');
      assert.deepEqual(wrong, [], 'a non-null answer here hides every later feature (feature-host first())');
    });

    it('runVerbOverride: Mine on a rock is no one\'s but street-objects\'', () => {
      setHallFeatures(halls);
      const rockT = { classId: 'rock_metal_1', label: 'Metal Rock', state: { rock: createMineRock('rock_metal_1') }, rockIndex: 0 };
      const wrong = [];
      for (const f of implementers('runVerbOverride')) {
        if (f.id === 'street-objects') continue;
        const out = f.runVerbOverride(rockT, 'mine', bareEngine('multiplayer'));
        if (out != null) wrong.push(`${f.id} -> ${JSON.stringify(out)}`);
      }
      assert.deepEqual(wrong, []);
    });

    it('no false for a foreign target from any hook two or more features answer through query()', () => {
      setHallFeatures(halls);
      const wrong = [];
      for (const hook of queriedHooks()) {
        const impl = implementers(hook);
        if (impl.length < 2) continue;
        for (const f of impl) {
          let out;
          try {
            out = f[hook](FOREIGN_TARGET(), FOREIGN_VERB, bareEngine('multiplayer'));
          } catch {
            continue; // a hook whose arguments are not (target, verb, engine) is not this check's
          }
          if (out === false) wrong.push(`${f.id}.${hook}`);
        }
      }
      assert.deepEqual(wrong, [], 'answer null for what is not yours (R58)');
    });
  });
}

/** One rock and one peat bog on a shared street, and a fake realtime client (as tests/street-objects.test.js). */
function rig() {
  const sent = [];
  const listeners = new Map();
  const client = {
    state: 'online',
    wanted: 'GSTREET',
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
  const rock = createMineRock('rock_metal_1');
  const peat = createResourceNode('peat_1');
  const rockT = { classId: 'rock_metal_1', label: 'Metal Rock', state: { rock }, rockIndex: 0 };
  const peatT = { classId: 'peat_1', featureId: 'resource-nodes', resourceKey: 'peat_1:0' };
  const engine = {
    mode: 'multiplayer',
    started: true,
    streetTsid: 'GSTREET',
    inv: { fancy_pick: 1, shovel: 1 },
    pc: { energy: 200, imaginationUpgrades: [] },
    learnedSkills: ['mining_1'],
    toolState: null,
    interactables: [rockT],
    data: {},
    activeBuffIds: () => [],
    setData(k, v) { this.data[k] = String(v); },
    toast() {},
    pushActivity() {},
    playSound() {},
    refreshRock() {},
    say() {},
    busy: () => false,
    acting: () => false,
    query(hook) {
      if (hook === 'realtimeClient') return client;
      if (hook === 'streetResourceNodes') {
        return [{ key: 'peat_1:0', classTsid: 'peat_1', node: peat, target: peatT, refresh() {}, ready: () => true }];
      }
      return null;
    },
    executeVerb() {},
  };
  streetObjectsFeature._reset();
  streetObjectsFeature.onTick(16, 0, engine);
  client.emit('roster', { street: 'GSTREET', players: [] });
  client.emit('msg:objs', { t: 'objs', street: 'GSTREET', snap: true, objs: [] });
  streetObjectsFeature.onTick(16, 0, engine);
  return { engine, sent, rockT, peatT };
}

/** game.js runVerbFinish: `features.query('runVerbOverride', target, verbId, engine) === true` returns before the local swing. */
function whoAnswers(target, verbId, engine) {
  for (const f of FEATURES) {
    if (typeof f.runVerbOverride !== 'function') continue;
    const out = f.runVerbOverride(target, verbId, engine);
    if (out != null) return [f.id, out];
  }
  return [null, null];
}

describe('#1130 online, a swing at a shared object asks the server (the real feature list, in order)', () => {
  for (const halls of [false, true]) {
    it(`halls ${halls ? 'on' : 'off'}: Mine on a rock reaches street-objects, which sends obj_act`, () => {
      setHallFeatures(halls);
      const r = rig();
      assert.deepEqual(whoAnswers(r.rockT, 'mine', r.engine), ['street-objects', true]);
      assert.equal(r.sent.filter((m) => m.t === 'obj_act').length, 1);
    });

    it(`halls ${halls ? 'on' : 'off'}: the feature host's query answers true, so game.js does not swing locally`, () => {
      setHallFeatures(halls);
      const r = rig();
      const host = createFeatureHost(FEATURES);
      assert.equal(host.query('runVerbOverride', r.rockT, 'mine', r.engine), true);
      const asks = r.sent.filter((m) => m.t === 'obj_act');
      assert.equal(asks.length, 1);
      assert.equal(asks[0].id, 'rock:0');
    });

    it(`halls ${halls ? 'on' : 'off'}: Harvest on a peat bog reaches street-objects too`, () => {
      setHallFeatures(halls);
      const r = rig();
      const [id, out] = whoAnswers(r.peatT, 'harvest', r.engine);
      assert.equal(id, 'street-objects');
      assert.equal(out, true);
    });
  }
});
