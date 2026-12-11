/**
 * #930 (fnibbit): online, a street's Fireflies are the street's, as Glitch's npc_firefly items were.
 * - The street's own (spawner-made) are shared nodes like the Salmon: the one a player's open jar draws
 *   in goes into that jar and is gone for everyone until the spawner's 10 s are up (firefly_jar.js
 *   addFirefly 237-262, npc_firefly.js attracting_onMsg apiDelete, spawner.js spawn_interval).
 * - The ones let out of a jar (removeFirefly 444-470, escaping_onEnter 261-288) are new items on the
 *   street everyone there sees escape, and one jar's catch takes one for good, for everyone.
 * The server is groddle-afternoon-server objects_fireflies.go; street-objects-feature carries the
 * words, resource-nodes-feature draws them.
 */
import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

import { SERVER_NODE_VERBS, SHARED_NODE_CLASSES, createStreetCopy, sharedNodeVerb, takeObjs } from '../public/js/street-objects.js?v=356b4670';
import { createResourceNode } from '../public/js/resource-nodes.js?v=e258215a';
import { streetObjectsFeature } from '../public/js/features/street-objects-feature.js?v=00b23da0';
import { resourceNodesFeature } from '../public/js/features/resource-nodes-feature.js?v=7b4a83ef';
import { ruleTables } from '../tools/build-realtime-objects.mjs';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');
const ID = 'node:npc_firefly:0';
const TRANTS = Object.fromEntries(['trant_fruit', 'trant_egg', 'trant_bean', 'trant_bubble', 'trant_spice', 'trant_gas'].map((id) => [id, { fruitCapMap: [], fruitProdMap: [] }]));

/** street-objects-feature on a swampy street with one Firefly of its own; `flies`: the snapshot's let-out ones. */
function rig({ mode = 'multiplayer', spots = { [ID]: [600, 500] }, flies = [], room = 'SWAMP' } = {}) {
  const listeners = new Map();
  const sent = [];
  const heard = [];
  const client = {
    state: 'online',
    wanted: room,
    me: { id: 7 },
    on(type, fn) {
      if (!listeners.has(type)) listeners.set(type, []);
      listeners.get(type).push(fn);
      return () => {};
    },
    send(t, m) { sent.push({ t, ...m }); return true; },
    emit(type, detail) {
      for (const fn of listeners.get(type) || []) fn(detail);
    },
  };
  const entity = { key: 'npc_firefly:0', classTsid: 'npc_firefly', x: 600, y: 500, node: createResourceNode('npc_firefly', { now: Date.now() }), target: null };
  const engine = {
    mode,
    started: true,
    streetTsid: 'SWAMP',
    inv: {},
    pc: { energy: 200, imaginationUpgrades: [] },
    learnedSkills: [],
    interactables: [],
    data: {},
    activeBuffIds: () => [],
    setData(k, v) { this.data[k] = String(v); },
    toast() { throw new Error('a Firefly at the jar says nothing'); },
    pushActivity() {},
    playSound() {},
    query(hook, ...args) {
      if (hook === 'realtimeClient') return client;
      if (hook === 'streetResourceNodes') return [{ key: entity.key, classTsid: entity.classTsid, node: entity.node, target: null, refresh() {}, ready: () => true, reason: () => '', moveTo: () => ({ x: 600, y: 500 }) }];
      if (hook === 'sharedFirefliesSnap' || hook === 'sharedFirefliesChange') heard.push([hook, args[0]]);
      return null;
    },
  };
  streetObjectsFeature._reset();
  streetObjectsFeature.onTick(16, 0, engine);
  client.emit('roster', { street: 'SWAMP', players: [] });
  client.emit('msg:objs', { t: 'objs', street: 'SWAMP', snap: true, objs: [], spots, flies });
  return { engine, client, sent, entity, heard };
}

describe('#930 a street\'s own Fireflies are shared nodes', () => {
  it('npc_firefly is a shared node class; the server takes "catch", which no menu shows', () => {
    assert.ok(SHARED_NODE_CLASSES.includes('npc_firefly'));
    assert.deepEqual([...SERVER_NODE_VERBS.npc_firefly], ['catch']);
    assert.equal(sharedNodeVerb('npc_firefly', 'catch'), false, 'never a menu verb');
    const rules = ruleTables(TRANTS);
    assert.deepEqual(rules.nodes.npc_firefly, { model: 'respawn', min: 0, max: 1, initial: 1, ready: 1, verbs: ['catch'], regrow: [10000, 10000, 10000] });
  });

  it('the first jar it reaches has it: the page asks the street and takes it only on the go-ahead', () => {
    const { engine, client, sent, entity } = rig();
    const answers = [];
    assert.equal(streetObjectsFeature.sharedFireflyCatch(entity.key, null, (ok) => answers.push(ok), engine), true);
    const asks = sent.filter((m) => m.t === 'obj_act');
    assert.equal(asks.length, 1);
    assert.deepEqual([asks[0].id, asks[0].verb], [ID, 'catch']);
    assert.deepEqual(answers, [], 'nothing before the answer');
    client.emit('msg:obj_ok', { t: 'obj_ok', req: asks[0].req, id: ID, verb: 'catch', before: { id: ID, units: 1, in: 0 }, obj: { id: ID, units: 0, in: 10000 } });
    assert.deepEqual(answers, [true]);
    assert.equal(entity.node.depleted, true, 'gone until the spawner puts another out');
    assert.ok(Math.abs(entity.node.respawnAt - Date.now() - 10000) < 1000);
  });

  it('caught first by someone else: refused, and gone here too', () => {
    const { engine, client, sent, entity } = rig();
    const answers = [];
    streetObjectsFeature.sharedFireflyCatch(entity.key, null, (ok, msg) => answers.push([ok, msg.code]), engine);
    const ask = sent.find((m) => m.t === 'obj_act');
    client.emit('msg:obj_no', { t: 'obj_no', req: ask.req, id: ID, verb: 'catch', code: 'not_ready', message: 'That Firefly is gone.', obj: { id: ID, units: 0, in: 6000 } });
    assert.deepEqual(answers, [[false, 'not_ready']]);
    assert.equal(entity.node.depleted, true);
  });

  it('the socket going before the answer sends it back to its box', () => {
    const { engine, client, entity } = rig();
    const answers = [];
    streetObjectsFeature.sharedFireflyCatch(entity.key, null, (ok, msg) => answers.push([ok, msg.code]), engine);
    client.state = 'reconnecting';
    client.emit('state', { state: 'reconnecting' });
    assert.deepEqual(answers, [[false, 'offline']]);
  });

  it('another player\'s catch takes it from this street too', () => {
    const { engine, client, entity } = rig();
    client.emit('msg:objs', { t: 'objs', street: 'SWAMP', objs: [{ id: ID, units: 0, in: 9000 }] });
    streetObjectsFeature.onTick(16, Date.now(), engine);
    assert.equal(entity.node.depleted, true);
  });

  it('alone, at home, or with a server that lays out no Firefly, it stays the player\'s own', () => {
    const solo = rig({ mode: 'solo' });
    assert.equal(streetObjectsFeature.sharedFireflyCatch(solo.entity.key, null, () => {}, solo.engine), null);
    const old = rig({ spots: {} });
    assert.equal(streetObjectsFeature.sharedFireflyCatch(old.entity.key, null, () => {}, old.engine), null);
    assert.equal(old.sent.filter((m) => m.t === 'obj_act').length, 0);
  });
});

describe('#930 Fireflies let out of a jar are the street\'s', () => {
  it('the snapshot names them, and resource-nodes-feature hears it', () => {
    const { heard } = rig({ flies: [[3, 900, 300]] });
    assert.deepEqual(heard, [['sharedFirefliesSnap', [[3, 900, 300]]]]);
    const copy = createStreetCopy();
    takeObjs(copy, { street: 'S', snap: true, objs: [], flies: [] });
    assert.equal(copy.flies, true, 'an empty list still says the server shares them');
    takeObjs(copy, { street: 'S', snap: true, objs: [] });
    assert.equal(copy.flies, false, 'an older server: each page keeps its own');
  });

  it('one let out is the street\'s: the server numbers it, and the others hear it escape', () => {
    const { engine, client, sent, heard } = rig();
    let got = null;
    assert.equal(streetObjectsFeature.sharedFireflyOut([{ x: 1200.4, y: 300, fx: 640, fy: 400 }], (ok, msg) => { got = [ok, msg.n]; }, engine), true);
    const out = sent.find((m) => m.t === 'obj_ffly');
    assert.deepEqual([out.do, out.x, out.y, out.fx, out.fy], ['out', 1200, 300, 640, 400]);
    client.emit('msg:obj_ok', { t: 'obj_ok', req: out.req, id: 'ffly:4', verb: 'out', n: 4 });
    assert.deepEqual(got, [true, 4]);
    client.emit('msg:obj_fflies', { t: 'obj_fflies', street: 'SWAMP', add: [{ n: 5, x: 100, y: 200, fx: 300, fy: 300 }], by: 9 });
    client.emit('msg:obj_fflies', { t: 'obj_fflies', street: 'ELSEWHERE', gone: [5], by: 9 });
    assert.deepEqual(heard.filter(([h]) => h === 'sharedFirefliesChange').map(([, m]) => m.add?.[0]?.n), [5], 'only this street\'s');
  });

  it('a jar\'s catch of one asks for it by number; someone else\'s jar first and it is gone', () => {
    const { engine, client, sent } = rig({ flies: [[5, 700, 300]] });
    const answers = [];
    assert.equal(streetObjectsFeature.sharedFireflyCatch('jarfly:s5', 5, (ok, msg) => answers.push([ok, msg.code || '']), engine), true);
    const ask = sent.find((m) => m.t === 'obj_ffly');
    assert.deepEqual([ask.do, ask.n], ['catch', 5]);
    client.emit('msg:obj_no', { t: 'obj_no', req: ask.req, id: 'ffly:5', verb: 'catch', code: 'gone', message: 'That Firefly is gone.' });
    assert.deepEqual(answers, [[false, 'gone']]);
  });

  it('solo, or a server that keeps no let-out Fireflies, the page keeps its own', () => {
    const solo = rig({ mode: 'solo' });
    assert.equal(streetObjectsFeature.sharedFireflyOut([{ x: 1, y: 2, fx: 3, fy: 4 }], () => {}, solo.engine), null);
    const old = rig({ flies: null });
    assert.equal(streetObjectsFeature.sharedFireflyOut([{ x: 1, y: 2, fx: 3, fy: 4 }], () => {}, old.engine), null);
  });
});

describe('#930 resource-nodes-feature draws the street\'s let-out Fireflies', () => {
  /** An empty swampy street (no nodes of its own), drawn at once. */
  function street() {
    const data = {};
    const engine = {
      mode: 'multiplayer',
      streetTsid: 'SWAMP',
      population: { resourceNodeClasses: [] },
      placement: () => [],
      streetSlot: () => data,
      setData(k, v) { this.data[k] = String(v); },
      data: {},
      param: () => null,
      inv: {},
      pc: {},
      save() {},
      query() {
        return null;
      },
    };
    resourceNodesFeature.onStreetClear();
    resourceNodesFeature.onStreetEnter({ tsid: 'SWAMP' }, engine);
    return { engine, data };
  }

  it('the server\'s list, then each change, is what the street shows', () => {
    const { engine } = street();
    assert.equal(engine.data.fireflyShared, 'local');
    resourceNodesFeature.sharedFirefliesSnap([[3, 900, 300], [4, 1000, 320], ['x', 1, 1]], engine);
    assert.equal(engine.data.fireflyShared, 'shared:3,4');
    assert.equal(engine.data.fireflyLoose, '2');
    resourceNodesFeature.sharedFirefliesChange({ add: [{ n: 6, x: 50, y: 60, fx: 70, fy: 80 }], gone: [3] }, engine);
    assert.equal(engine.data.fireflyShared, 'shared:4,6');
    assert.equal(engine.data.fireflyLoose, '2');
    resourceNodesFeature.onStreetClear();
    assert.equal(resourceNodesFeature._state().entities, 0);
  });

  it('the save\'s let-out ones there are handed to the street once, and leave the save', () => {
    // (Drawn entities need Pixi: the two-player check covers the run; here the shape.)
    const src = readFileSync(join(root, 'public/js/features/resource-nodes-feature.js'), 'utf8');
    const body = src.slice(src.indexOf('function applySharedFlies('), src.indexOf('/** It could not go into the jar'));
    assert.match(body, /const saved = entities\.filter\(\(e\) => String\(e\.key\)\.startsWith\(JARFLY_PREFIX\) && !e\.shared\)\.slice\(0, 50\);/);
    assert.match(body, /engine\.query\?\.\('sharedFireflyOut', saved\.map\(fireflyBoxCentre\), \(ok, msg\) => \{/);
    assert.match(body, /if \(slot\) slot\.jarFlies = \(slot\.jarFlies \|\| \[\]\)\.filter\(\(r\) => !handed\.has\(`\$\{JARFLY_PREFIX\}\$\{r\.n\}`\)\);/);
    assert.match(body, /\}, engine, \{ keep: true \}\);/);
    // A street's let-out ones are never written to the save once the street keeps them.
    assert.match(src, /if \(!String\(entity\.key\)\.startsWith\(JARFLY_PREFIX\) \|\| entity\.shared\) return;\n  const slot = jarFliesSlot\(engine\);\n  if \(!slot\) return;\n  const n = Number\(String\(entity\.key\)\.slice\(JARFLY_PREFIX\.length\)\);\n  const c = fireflyBoxCentre/);
  });

  it('a Firefly at the jar asks the street first, and waits at its mouth for the answer', () => {
    const src = readFileSync(join(root, 'public/js/features/resource-nodes-feature.js'), 'utf8');
    const body = src.slice(src.indexOf('function fireflyReachedJar('), src.indexOf('function releaseHold('));
    assert.match(body, /engine\.query\?\.\('sharedFireflyCatch', entity\.key, letOut \? entity\.ffly : null, done, engine\)/);
    assert.match(body, /if \(asked == null\) \{\s+catchFirefly\(engine, entity\);/);
    assert.match(body, /entity\.view\.flight = \{ mode: 'held' \}/);
    // A let-out one online is the server's to tell everyone about.
    const out = src.slice(src.indexOf('function letOutFirefly('), src.indexOf('function applySharedFlies('));
    assert.match(out, /engine\.query\?\.\('sharedFireflyOut', \[\{ x: to\.x, y: to\.y, fx: start\.x, fy: start\.y \}\]/);
  });
});
