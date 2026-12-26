/**
 * #1861, the release review: Note Poles joined the classes whose copies keep words, and a key-holder's cabinet
 * moves refused all of those, plain poles too, which v0.125.0 let through. Plain poles go both ways again; one
 * with a look is the owner's to move (the site keeps counts for a friend's move, and refuses the take:
 * tests/home-storage-ledger.test.js). Glitch's cabinets held the item itself, whoever moved it.
 *
 * The real feature (home-storage-feature) on a fake page and a realtime client that records.
 * Run: node --test tests/key-holder-poles-1861.test.js
 */
import assert from 'node:assert/strict';
import { after, before, beforeEach, describe, it } from 'node:test';
import { addItem, countItem, ensureItem } from '../public/js/inventory.js?v=f2b875a0';
import { TOOL_CONDITION_CATALOG, bindToolInventory, copyTags, createToolConditionState, keepsOnlyLook, setCopyTag, setToolRemaining, toolCopies } from '../public/js/tools.js?v=0ee68ad3';
import { readFileSync } from 'node:fs';
import { SITE_DIR, skipWithoutSite } from '../tools/repos.mjs';
import { NOTE_POLE_ITEM } from '../public/js/home-street-mp.js?v=ff93b50d';
import { applyOwnerOp } from '../public/js/home-storage.js?v=63f4b787';
import { homeStorageFeature } from '../public/js/features/home-storage-feature.js?v=c4af3a05';
import { visitSceneTsid } from '../public/js/neighbours-mp.js?v=cfb5d10c';
import { chain, fakePixi } from './fake-scene.js';

const C = 'note_pole';
const A = { size: 'Short', pole: '4', sign: '7', flip: true };
const B = { size: 'Medium', pole: '2', sign: '1' };
const WHY = 'This Note Pole has its own look. Only the owner can move it in or out of a cabinet.';
ensureItem(C, { ...NOTE_POLE_ITEM });

describe('a key-holder at a friend\'s cabinet', () => {
  const saved = {};
  const on = {};
  const sent = [];
  let engine;
  let S;
  const poles = (...looks) => {
    engine.inv = {};
    engine.toolState = createToolConditionState();
    bindToolInventory(engine.toolState, engine.inv);
    addItem(engine.inv, C, looks.length);
    looks.forEach((l, i) => setCopyTag(engine.toolState, C, i, l));
  };
  const put = (copy) => homeStorageFeature.runPackVerb(C, 'cabinet_put', engine, { copy });
  const answer = (msg) => on['msg:cabinet_moved']({ op: sent.at(-1)?.op, status: 'settled', owner: 7, uid: 5, class: C, n: 1, ...msg });

  before(() => {
    for (const k of ['document', 'window', 'fetch', 'PIXI', 'requestAnimationFrame', 'groddleHomeStorage', 'innerWidth', 'innerHeight', 'addEventListener', 'removeEventListener', 'getComputedStyle']) saved[k] = globalThis[k];
    globalThis.document = new Proxy({ baseURI: 'https://groddle.localhost/', createElement: () => chain, body: chain, head: chain, documentElement: chain }, { get: (t, k) => (k in t ? t[k] : () => null) });
    globalThis.window = globalThis;
    globalThis.PIXI = fakePixi;
    globalThis.requestAnimationFrame = () => 0;
    globalThis.addEventListener = () => {};
    globalThis.removeEventListener = () => {};
    globalThis.getComputedStyle = () => chain;
    globalThis.fetch = async () => ({ status: 200, ok: true, headers: { get: () => null }, json: async () => ({ key: true, contents: [{ classTsid: C, count: 1 }] }), text: async () => '' });
    const client = { state: 'online', me: { id: 1 }, on(k, f) { on[k] = f; }, send(t, f) { sent.push({ t, ...f }); return true; } };
    engine = {
      mode: 'multiplayer', started: true, PIXI: fakePixi, streetTsid: visitSceneTsid(7, 'interior'), pc: {}, inv: {}, interactables: [], entityLayer: chain,
      query: (h) => (h === 'realtimeClient' ? client : null), homeContext: () => ({}), setData() {}, save() {}, refreshPack() {}, playSound() {}, toast() {}, pushActivity() {}, register: (t) => t, unregister() {},
    };
    homeStorageFeature.init(engine);
    S = globalThis.groddleHomeStorage;
    const cabinet = { id: 5, classTsid: 'bag_furniture_cabinet', x: 300, y: 620, contents: [{ classTsid: C, count: 1 }] };
    homeStorageFeature.homeStorageVisit({ owner: 7, name: 'Ada', room: 'interior', key: true, spots: { pieces: [{ item: cabinet, x: 300 }] } }, engine);
    homeStorageFeature.onTick(16, 1000, engine);
  });
  after(() => {
    for (const [k, v] of Object.entries(saved)) {
      if (v === undefined) delete globalThis[k];
      else globalThis[k] = v;
    }
  });
  beforeEach(() => {
    homeStorageFeature.runVerb({ classId: 'home_storage', state: { uid: 5, owner: false } }, 'cabinet_open', engine);
    assert.equal(S.state().win?.owner, 7, 'the friend\'s cabinet is open');
    sent.length = 0;
  });

  it('puts a plain pole in, and the plain one is the one that leaves', () => {
    poles(A, null, B);
    assert.deepEqual(homeStorageFeature.packVerbs(C, engine).map((v) => [v.enabled, v.reason]), [[true, '']]);
    put(1);
    assert.deepEqual(sent.map((f) => [f.t, f.kind, f.class, f.n]), [['cabinet_move', 'put', C, 1]]);
    answer({ kind: 'put' });
    assert.deepEqual(copyTags(engine.toolState, C), [A, B]);
    assert.equal(countItem(engine.inv, C), 2);
  });

  it('a pole with a look stays, with the reason, and no plain one goes in its place', () => {
    poles(A, null);
    put(0);
    assert.equal(sent.length, 0);
    poles(A);
    assert.deepEqual(homeStorageFeature.packVerbs(C, engine).map((v) => [v.enabled, v.reason]), [[false, WHY]]);
    put(null);
    assert.equal(sent.length, 0);
    assert.equal(countItem(engine.inv, C), 1);
  });

  it('takes a pole out; the site refuses one with a look and nothing comes', () => {
    poles(A);
    assert.equal(S.take(0, 1), 1);
    assert.deepEqual([sent[0].kind, sent[0].slot], ['take', 0]);
    answer({ kind: 'take', status: 'refused', why: 'words', text: WHY });
    assert.equal(countItem(engine.inv, C), 1);
    S.take(0, 1);
    answer({ kind: 'take' });
    assert.deepEqual(copyTags(engine.toolState, C), [A, null], 'a plain pole, beside my own');
  });

  it('everything else whose copies keep words, and tools, stay the owner\'s as before', () => {
    engine.inv.npc_cubimal_chick = 1;
    engine.inv.pick = 1;
    for (const c of ['npc_cubimal_chick', 'pick']) assert.equal(homeStorageFeature.packVerbs(c, engine)[0].enabled, false, c);
  });

  it('the refill a changed game could have had: a bottle put in with one use came back full, so the site refuses the move', () => {
    const POTION = 'potion_rook_balm';
    engine.inv = { [POTION]: 1 };
    engine.toolState = createToolConditionState();
    bindToolInventory(engine.toolState, engine.inv);
    setToolRemaining(engine.toolState, POTION, 1);
    // The site's answers, as they were for a game that asked (tests/home-storage-ledger.test.js: refused now).
    answer({ class: POTION, kind: 'put', op: 'cab-00000000000000a1' });
    answer({ class: POTION, kind: 'take', op: 'cab-00000000000000a2' });
    assert.deepEqual(toolCopies(engine.toolState, POTION).map((c) => c.remaining), [5]);
  });

  it('this game never asks for one: every class the site refuses for its uses is refused here before it is sent', { skip: skipWithoutSite }, () => {
    const items = JSON.parse(readFileSync(`${SITE_DIR}/data/economy.json`, 'utf8')).items;
    const wears = Object.keys(items).filter((c) => items[c].pts > 0);
    assert.ok(wears.includes('potion_rook_balm') && wears.includes('sneezing_powder') && !wears.includes(C));
    for (const c of wears) {
      engine.inv = { [c]: 1 };
      bindToolInventory(engine.toolState, engine.inv);
      assert.equal(homeStorageFeature.packVerbs(c, engine)[0].enabled, false, c);
      homeStorageFeature.runPackVerb(c, 'cabinet_put', engine, {});
      // The group cabinet's window refuses the same classes (group-hall-social-feature.js accepts: isTool).
      assert.ok(TOOL_CONDITION_CATALOG[c] && !keepsOnlyLook(c), c);
    }
    assert.deepEqual(sent, []);
    engine.inv = { cherry: 2 };
    homeStorageFeature.runPackVerb('cherry', 'cabinet_put', engine, {});
    assert.deepEqual(sent.map((f) => [f.kind, f.class, f.n]), [['put', 'cherry', 2]], 'plain goods still go');
  });
});

describe('the owner\'s side (applyOwnerOp): the plain copy is the one that left', () => {
  const house = (contents) => ({ placed: [{ id: 5, classTsid: 'bag_furniture_cabinet', contents }] });
  const now = (d) => d.placed[0].contents.filter(Boolean).map((s) => [s.count, s.tags ?? null]);

  it('no slot named: not the last pole when that one has a look', () => {
    const d = house([{ classTsid: C, count: 1, points: [0] }, { classTsid: C, count: 1, points: [0], tags: [A] }]);
    assert.deepEqual(applyOwnerOp(d, { kind: 'take', uid: 5, classTsid: C, n: 1 }), { take: 0, give: 0 });
    assert.deepEqual(now(d), [[1, [A]]]);
  });

  it('in one slot: the plain Book, not the last', () => {
    const [x, y] = ['a', 'b'].map((k) => ({ key: k.repeat(16) }));
    const d = house([{ classTsid: 'book', count: 3, points: [0, 0, 0], tags: [x, null, y] }]);
    applyOwnerOp(d, { kind: 'take', uid: 5, classTsid: 'book', n: 1, slot: 0 });
    assert.deepEqual(now(d), [[2, [x, y]]]);
  });

  it('plain things are as before, and a count the plain ones cannot carry still comes off', () => {
    const d = house([{ classTsid: 'plum', count: 4 }, { classTsid: 'plum', count: 2 }]);
    applyOwnerOp(d, { kind: 'take', uid: 5, classTsid: 'plum', n: 5, slot: 0 });
    assert.deepEqual(now(d), [[1, null]]);
    const e = house([{ classTsid: C, count: 1, tags: [A] }]);
    assert.deepEqual(applyOwnerOp(e, { kind: 'take', uid: 5, classTsid: C, n: 2, slot: 0 }), { take: 1, give: 0 });
  });
});
