/**
 * I1396 (montuos, #2257): "Leave a package" at another player's Butler showed the whole pack as one list with no
 * search. It is the shared item picker now (js/ui/item-picker.js), as in Give, the Auction House and your own Butler:
 * the search, How many right under the pick with Max and Just One, and Leave it at the foot as before.
 * What it must keep: every wrapped box and every copy with its own wear or name is a choice of its own and is the
 * one that goes; the count is capped as it was (the class's stackmax); a stack dragged on arrives picked at its count.
 * Run: node --test tests/butler-package-picker-i1396.test.js
 */
import assert from 'node:assert/strict';
import { after, before, beforeEach, describe, it } from 'node:test';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';

import { neighboursMpFeature } from '../public/js/features/neighbours-mp-feature.js?v=b8f4dbad';
import { ITEM_CATALOG, addItem, createInventory } from '../public/js/inventory.js?v=f2b875a0';
import { bindToolInventory, createToolConditionState, setCopyTag } from '../public/js/tools.js?v=b7d8e78e';
import { FakeEl, Display, fakePixi } from './fake-scene.js';

const src = readFileSync(join(import.meta.dirname, '..', 'public', 'js', 'features', 'neighbours-mp-feature.js'), 'utf8');
const WRAPPED = 'bag_gift_box_wrapped';
const CUBIMAL = 'npc_cubimal_butler';
const VIEW = {
  owner: { id: 7, name: 'Ada' },
  home: { owned: true, style: 'meadow' },
  homes: { decor: { placed: [] }, cult: { items: [] } },
  key: false,
  pass: { token: 'pass.sig', expiresIn: 1800 },
  butler: { owned: true, name: 'Pip', parts: {}, post: null },
};
const BOXES = [
  { id: 'box-1', items: [{ c: 'cherry', n: 2 }], from: { name: 'Bo' } },
  { id: 'box-2', items: [{ c: 'apple', n: 1 }], from: { name: 'Cy' } },
];
const wait = (ms = 0) => new Promise((r) => setTimeout(r, ms));

describe('I1396 Leave a package is the shared item picker', () => {
  const saved = {};
  let engine;
  let body;
  let session;
  const sent = [];
  const prompts = [];

  before(async () => {
    for (const k of ['document', 'fetch', 'groddleNeighbours', 'GRODDLE_MP_BOOT', 'PIXI']) saved[k] = globalThis[k];
    body = new FakeEl('body');
    globalThis.document = { baseURI: 'https://groddle.localhost/', createElement: (t) => new FakeEl(t), createTextNode: (t) => ({ text: t }), head: new FakeEl('head'), body, getElementById: () => null, querySelector: () => null };
    globalThis.GRODDLE_MP_BOOT = { nonce: 'abcdef0123' };
    globalThis.PIXI = fakePixi;
    globalThis.fetch = async (url) => {
      if (!String(url).startsWith('https://groddle.localhost/wp-json/')) return { status: 404, ok: false, headers: { get: () => null }, json: async () => null };
      const path = String(url).replace('https://groddle.localhost/wp-json/groddle/v1/', '');
      const out = path === 'homes/7' ? VIEW : path === 'homes/visitors' ? { allow: false } : { given: [], received: [] };
      return { status: 200, ok: true, headers: { get: () => null }, json: async () => out };
    };
    const client = { state: 'online', me: { id: 1, name: 'Bo' }, on: () => () => {}, send(type, msg) { sent.push([type, msg]); return true; } };
    const entityLayer = new Display();
    const inv = createInventory({});
    const toolState = bindToolInventory(createToolConditionState(), inv);
    for (const [c, n] of Object.entries({ apple: 12, onion_seed: 4, [CUBIMAL]: 2, [WRAPPED]: 2 })) addItem(inv, c, n);
    setCopyTag(toolState, CUBIMAL, 1, 'Rufus');
    engine = {
      mode: 'multiplayer', started: true, PIXI: fakePixi, entityLayer, groundY: 870, inv, toolState,
      streetTsid: 'GLI32N0F1UD114O',
      street: { label: 'Archimedes Acres', hubName: 'Groddle Meadow' },
      player: { x: 100, y: 870 },
      interactables: [],
      query: (hook) => (hook === 'realtimeClient' ? client : hook === 'giftBoxList' ? BOXES : null),
      param: () => null,
      homeContext: () => ({ inHome: false, room: 'street' }),
      transientInstance: () => false,
      setData() {}, toast() {}, pushActivity() {}, achievement() {}, say() {}, refreshPack() {}, save() {},
      prompt(p) { prompts.push(p); },
      register(t) { engine.interactables.push(t); return t; },
      clear() {
        for (const s of [...entityLayer.children]) entityLayer.removeChild(s);
        neighboursMpFeature.onStreetClear?.(engine);
        engine.interactables = [];
      },
      enterScene(scene) { engine.clear(); engine.streetTsid = scene.tsid; },
      async enter(tsid) { engine.clear(); engine.streetTsid = tsid; neighboursMpFeature.onStreetEnter(engine.street, engine); },
    };
    neighboursMpFeature.onTick(16, 0, engine);
    await wait(5);
    session = globalThis.groddleNeighbours;
    assert.equal(await session.visitHome(7), true);
  });

  after(() => {
    for (const [k, v] of Object.entries(saved)) {
      if (v === undefined) delete globalThis[k];
      else globalThis[k] = v;
    }
  });

  beforeEach(() => { sent.length = 0; prompts.length = 0; session.butler.busy = false; });

  const find = (attr) => body.all().find((e) => attr in e.attrs);
  const tiles = () => find('data-butler-grid').children;
  const words = (t) => t.attrs['aria-label'];
  const open = () => {
    assert.equal(session.runButler('mp_butler_leave_package'), true);
    return tiles();
  };
  /** Says yes, sends without a note: the item that went. */
  const go = () => {
    find('data-butler-leave').fire('click');
    prompts.at(-1).onChoice(true);
    find('data-butler-skip').fire('click');
    session.butler.busy = false; // the server's answer (#1373)
    return sent.at(-1)[1].item;
  };

  it('every wrapped box and every copy of its own is a tile of its own', () => {
    const list = open();
    assert.deepEqual(list.filter((t) => t.attrs['data-butler-gift-box']).map((t) => t.attrs['data-butler-gift-box']), ['box-1', 'box-2']);
    assert.match(words(list.find((t) => t.attrs['data-butler-gift-box'] === 'box-2')), / from Cy$/);
    const cubimals = list.filter((t) => t.attrs['data-butler-stack'] === CUBIMAL);
    assert.equal(cubimals.length, 2);
    assert.ok(cubimals.some((t) => /Rufus/.test(words(t))), 'the named one says its name');
    assert.equal(list.filter((t) => t.attrs['data-butler-stack'] === 'apple').length, 1);
    assert.equal(find('data-butler-grid').style.gridAutoRows, 'max-content', 'a note is not cut off in a list that scrolls');
  });

  it('the search leaves the things that match, and Enter takes the first', () => {
    open();
    const search = find('data-butler-find');
    search.value = 'onion';
    search.fire('input');
    assert.deepEqual(tiles().map((t) => t.attrs['data-butler-stack']), ['onion_seed']);
    search.fire('keydown', { key: 'Enter' });
    assert.equal(tiles()[0].attrs['aria-pressed'], 'true');
    assert.deepEqual(go(), { c: 'onion_seed', n: 1 });
  });

  it('the thing picked is the thing that goes: that box, that copy', () => {
    open().find((t) => t.attrs['data-butler-gift-box'] === 'box-2').fire('click');
    const box = go();
    assert.deepEqual([box.c, box.n, box.ref], [WRAPPED, 1, 'box-2']);
    open().find((t) => t.attrs['data-butler-stack'] === CUBIMAL && /Rufus/.test(words(t))).fire('click');
    const copy = go();
    assert.deepEqual([copy.c, copy.n, copy.t], [CUBIMAL, 1, 'Rufus']);
  });

  it('the count has Max and Just One, never past what is held or the class\'s stack', () => {
    open().find((t) => t.attrs['data-butler-stack'] === 'apple').fire('click');
    const chosen = find('data-butler-chosen');
    assert.ok(find('data-butler-max') && find('data-butler-one') && find('data-butler-count'));
    chosen.querySelector('.count-pop-max').fire('click');
    assert.equal(go().n, Math.min(12, ITEM_CATALOG.apple.stackMax || 12));
    // Just One is one, then Leave it.
    open().find((t) => t.attrs['data-butler-stack'] === 'apple').fire('click');
    const before = prompts.length;
    find('data-butler-chosen').querySelector('.count-pop-one').fire('click');
    assert.equal(prompts.length, before + 1, 'the Butler asks');
    assert.match(prompts.at(-1).text, /this Apple/i);
    prompts.at(-1).onChoice(false);
    assert.equal(sent.length, 1, 'a no sends nothing');
  });

  it('a menu opens in the search, a dragged stack at its count; on a phone nothing opens the keyboard', () => {
    assert.match(src, /return picker\.open\(\{ search: !drop \}\) \|\| ok;/);
    assert.match(src, /if \(start !== true\) \(start \|\| bpanel\.querySelector\(/);
    assert.doesNotMatch(src, /butler-stacks/, 'the old list is gone');
  });
});
