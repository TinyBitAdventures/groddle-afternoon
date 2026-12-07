/**
 * #1023 (live v0.94.0, Marylpole Mount Quarter 1200 block, online): a dropped Sno Cone offered only Bemoan;
 * Bemoan did nothing and the cone never melted. Online, a cone dropped on a public street is a shared stack
 * (drops-mp-feature), and the sno-cones feature read only the save's own rows (ownGroundRows). Root R50.
 *
 * Glitch (items/sno_cone_blue.js, all six colours): pick up only at home (113-116); Bemoan, for anyone
 * standing there, gives 19 iMG x count and deletes the cone (82-98, 334-338); a drop starts a 30-minute
 * melt (160) that deletes it (388-390). Here a shared cone's Bemoan and melt are the realtime server's
 * (groddle-afternoon-server drops_cones.go: one bemoaner, the cone off the site's ground for everyone);
 * the iMG lands with the server's answer, once by its op. Server side: drops_cones_test.go.
 *
 * Run: node --test tests/r1023-shared-sno-cone.test.js
 */
import { after, before, describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
import { BEMOAN_VERB, meltSnoCones, snoConesFeature } from '../public/js/features/sno-cones-feature.js?v=00a6ece5';
import { dropsMpFeature } from '../public/js/features/drops-mp-feature.js?v=002abe0e';
import { groundStacks } from '../public/js/ground-stacks.js?v=22792362';
import { bemoanSnoCone } from '../public/js/sno-cones.js?v=ee56fdb9';
import { loadContentCatalogsFromDir } from '../public/js/content-catalogs.js?v=500ab3e8';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');
const STREET = 'GQRMM1200BLOCK1';
const OP = 'drop-00000000000000c1';
const OP2 = 'drop-00000000000000c2';
const OP3 = 'drop-00000000000000c3';
const OP4 = 'drop-00000000000000c4';

/** A realtime client as the feature sees it (js/realtime-client.js on/send). */
function fakeClient() {
  const handlers = {};
  return {
    state: 'online',
    street: STREET,
    sent: [],
    on(ev, fn) { (handlers[ev] ||= []).push(fn); return () => {}; },
    send(kind, payload) { this.sent.push([kind, payload]); return true; },
    emit(ev, msg) { for (const fn of handlers[ev] || []) fn(msg); },
  };
}

const client = fakeClient();
const applied = new Set();
const calls = { activity: [], toasts: [] };
const features = [dropsMpFeature, snoConesFeature];
const engine = {
  mode: 'multiplayer', started: true, streetTsid: STREET, dropTsid: STREET, inv: {},
  pc: { level: 20, xp: 0, imagination: 0, mood: 75, energy: 50 },
  player: { x: 300, y: 500 },
  droppedItems: { version: 1, nextId: 1, streets: {} }, // the save holds nothing here: the cones are the server's
  collect(hook, ...args) {
    const out = [];
    for (const f of features) if (typeof f[hook] === 'function') out.push(...(f[hook](...args) || []));
    return out;
  },
  query(hook, ...args) {
    if (hook === 'realtimeClient') return client;
    if (hook === 'ledgerReceipt') {
      if (applied.has(args[0])) return false;
      applied.add(args[0]);
      return true;
    }
    for (const f of features) {
      if (typeof f[hook] !== 'function') continue;
      const out = f[hook](...args);
      if (out != null) return out;
    }
    return null;
  },
  achievement() {}, toast: (t) => calls.toasts.push(t), pushActivity: (t) => calls.activity.push(t),
  droppedItemsChanged() {}, redrawDroppedStacks() {}, save() {}, setData() {}, param: () => null,
  floatText() {}, updateHud() {}, refreshPack() {}, playSound() {},
  homeContext: () => ({ inHome: false, owned: false }),
};

before(async () => {
  await loadContentCatalogsFromDir(join(root, 'public/assets/content'));
  globalThis.document = { baseURI: 'https://groddle.localhost/' };
  globalThis.GRODDLE_MP_BOOT = { nonce: 'abcdef0123' };
  globalThis.fetch = async () => ({ status: 200, ok: true, headers: { get: () => null }, json: async () => ({ items: {}, untradeable: {} }), text: async () => '{}' });
  snoConesFeature._reset();
  dropsMpFeature.init(engine);
  dropsMpFeature.onTick(16, 0, engine);
});
after(() => {
  delete globalThis.document;
  delete globalThis.GRODDLE_MP_BOOT;
  delete globalThis.fetch;
  delete globalThis.groddleDrops;
});

const ago = (min) => Date.now() - min * 60 * 1000;
const stackRow = (id, at, c = 'sno_cone_blue', n = 1) => ({ id, c, n, x: 300, y: 500, at, by: { id: 7, name: 'Someone' } });
const targetOf = (id) => {
  const s = groundStacks(engine).find((row) => row.id === id);
  return s ? { classId: 'dropped_item', worldItemId: s.id, state: { ...s } } : null;
};

describe('#1023 a shared (online) dropped Sno Cone', () => {
  it('is offered Bemoan (pick up refused off home), as Glitch', () => {
    client.emit('msg:ground_state', { street: STREET, stacks: [stackRow(OP, ago(1), 'sno_cone_blue', 2)] });
    const verbs = snoConesFeature.decorateVerbs(targetOf(OP), [{ id: 'pickup', label: 'pick up', enabled: true }], engine);
    assert.equal(verbs.find((v) => v.id === 'pickup').enabled, false);
    assert.ok(verbs.some((v) => v.id === BEMOAN_VERB && v.enabled));
  });

  it('Bemoan gives 19 iMG x count and the cone goes, once (sno_cone_blue.js bemoan 82-98, apiDelete 334-338)', () => {
    const want = bemoanSnoCone('sno_cone_blue', { ...engine.pc }, 2).xp;
    snoConesFeature.runVerbOverride(targetOf(OP), BEMOAN_VERB, engine);
    assert.deepEqual(client.sent.at(-1), ['ground_bemoan', { id: OP }], 'asked of the server');
    assert.equal(engine.pc.xp, 0, 'nothing until the server says the cone went');
    const answer = { t: 'ground_bemoaned', op: `${OP}-b2`, id: OP, status: 'settled', c: 'sno_cone_blue', n: 2 };
    client.emit('msg:ground_bemoaned', answer);
    client.emit('msg:ground_gone', { id: OP, by: { id: 9, name: 'Me' }, why: 'bemoaned' });
    assert.equal(engine.pc.xp, want, `iMG given (${JSON.stringify(calls.activity)})`);
    assert.ok(want >= 19 * 2 * 0.5);
    assert.match(calls.activity.at(-1), /Sigh\. You should have known not to drop a cone\./);
    assert.equal(groundStacks(engine).length, 0, 'gone from the street');
    // The same answer again (a resend) gives nothing more.
    client.emit('msg:ground_bemoaned', answer);
    assert.equal(engine.pc.xp, want);
  });

  it('a refused Bemoan leaves the cone and gives nothing', () => {
    const xp = engine.pc.xp;
    client.emit('msg:ground_state', { street: STREET, stacks: [stackRow(OP2, ago(2), 'sno_cone_purple')] });
    snoConesFeature.runVerbOverride(targetOf(OP2), BEMOAN_VERB, engine);
    assert.deepEqual(client.sent.at(-1), ['ground_bemoan', { id: OP2 }]);
    client.emit('msg:ground_bemoaned', { t: 'ground_bemoaned', id: OP2, status: 'refused', why: 'busy', text: 'Someone is already busy with that sno cone.' });
    assert.equal(engine.pc.xp, xp);
    assert.equal(calls.toasts.at(-1), 'Someone is already busy with that sno cone.');
    assert.equal(groundStacks(engine).length, 1, 'the cone stays');
    // Someone else bemoaned it: it goes, with no iMG for this player.
    client.emit('msg:ground_gone', { id: OP2, by: { id: 11, name: 'Cy' }, why: 'bemoaned' });
    assert.equal(groundStacks(engine).length, 0);
    assert.equal(engine.pc.xp, xp);
  });

  it('melts 30 minutes after the drop (sno_cone_base drop 160, onMelt 388-390)', () => {
    client.emit('msg:ground_state', { street: STREET, stacks: [stackRow(OP3, ago(31), 'sno_cone_red'), stackRow(OP4, ago(10), 'sno_cone_green')] });
    const melted = meltSnoCones(engine, Date.now());
    assert.equal(melted, true, `a 31-minute-old shared cone did not melt; still on the ground: ${groundStacks(engine).length}`);
    assert.deepEqual(groundStacks(engine).map((s) => s.id), [OP4], 'the younger cone stays');
    assert.equal(meltSnoCones(engine, Date.now()), false);
  });
});
