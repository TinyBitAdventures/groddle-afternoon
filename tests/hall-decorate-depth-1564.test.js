/**
 * #1564: in the hall's Decorate window, Forward / Back changed only the drawing order and players read them
 * as moving a piece on the floor; a drag already moves it between back, middle and front. Each "In the room"
 * row now has Toward the wall / Toward you (home-arrange.js furnitureDepthStep, the drag's own move and save),
 * and the draw-order buttons read In front / Behind (the home's too).
 *
 * Run: node --test tests/hall-decorate-depth-1564.test.js
 */
import assert from 'node:assert/strict';
import { after, before, describe, it } from 'node:test';
import { existsSync, readFileSync } from 'node:fs';

import { Display, FakeEl, fakePixi } from './fake-scene.js';
import { HALL_TEXT, hallRoomDecor } from '../public/js/group-hall-social.js?v=d7bd01bd';
import { HALL_STREET_JOBS } from '../public/js/group-hall-street.js?v=22ed396c';
import { hallGatedFeature, setHallFeatures } from '../public/js/group-hall-lot.js?v=69600f67';
import { setHallDemo } from '../public/js/hall-demo.js?v=7930fd08';
import { normalizeHomeDecorState, restY } from '../public/js/home-decor.js?v=3b05f44a';
import { furnitureDepthStep, furnitureDepthTarget } from '../public/js/home-arrange.js?v=72afa4ce';
import { groupHallSocialFeature as F, hallSocialApi, hallSocialState, resetHallSocial } from '../public/js/features/group-hall-social-feature.js?v=56bf2446';
import { resetGroupHallStreet } from '../public/js/features/group-hall-street-feature.js?v=8279c2b8';

const wait = (ms = 30) => new Promise((r) => setTimeout(r, ms));
const copy = (o) => JSON.parse(JSON.stringify(o));

describe('#1564 furnitureDepthStep: the depths a drag reaches, one step at a time', () => {
  it('steps a hall piece back, middle, front and stops at each end', () => {
    const s = normalizeHomeDecorState(copy(hallRoomDecor(undefined)));
    const bench = s.placed.find((r) => r.classTsid === 'hall_furniture_bench');
    assert.equal(bench.plat, 'bookshelf');
    const x = bench.x;
    assert.equal(furnitureDepthTarget(bench, -1), null, 'already at the wall');
    assert.equal(furnitureDepthStep(s, bench.id, -1).ok, false);
    assert.equal(furnitureDepthStep(s, bench.id, 1).plat, 'chair');
    assert.equal(bench.y, restY(bench.classTsid, 'chair'));
    assert.equal(furnitureDepthStep(s, bench.id, 1).plat, 'front');
    assert.equal(bench.y, restY(bench.classTsid, 'front'));
    assert.equal(furnitureDepthStep(s, bench.id, 1).reason, 'edge', 'already at the front');
    assert.equal(furnitureDepthStep(s, bench.id, -1).plat, 'chair');
    assert.equal(bench.x, x, 'it keeps its place along the room');
  });

  it('a wall piece, a piece resting on another, or one with a single depth has no step', () => {
    assert.equal(furnitureDepthTarget({ classTsid: 'furniture_wallclock', slot: 'wall', x: 400, y: 300 }, 1), null);
    assert.equal(furnitureDepthTarget({ classTsid: 'hall_furniture_plinth', slot: 'floor', plat: 'chair', on: 3 }, 1), null);
    assert.equal(furnitureDepthTarget({ classTsid: 'hall_furniture_plinth', slot: 'floor' }, 1), null, 'no plat');
  });
});

describe('#1564 hall Decorate rows: Toward the wall / Toward you, In front / Behind', () => {
  const saved = {};
  const made = [];
  class FakeSource { constructor() { this.destroyed = false; } emit() {} resize() { return true; } update() {} on() {} once() {} off() {} }
  class FakeTexture { constructor(o = {}) { this.source = o.source || new FakeSource(); this.label = o.label || ''; this.destroyed = false; } }
  FakeTexture.EMPTY = new FakeTexture();
  FakeTexture.from = () => new FakeTexture();
  class FakeTexSprite extends Display { constructor(texture) { super(); this.texture = texture; } }
  const testPixi = new Proxy({ ImageSource: FakeSource, Texture: FakeTexture, Sprite: FakeTexSprite }, { get: (t, k) => (k in t ? t[k] : fakePixi[k]) });

  before(() => {
    for (const k of ['document', 'fetch', 'Image', 'PIXI', 'window']) saved[k] = globalThis[k];
    globalThis.PIXI = testPixi;
    globalThis.Image = class { set src(_u) {} addEventListener() {} };
    globalThis.window = { addEventListener() {}, removeEventListener() {} };
    globalThis.document = {
      baseURI: 'https://groddle.localhost/play/',
      createElement: (tag) => {
        const node = new FakeEl(tag);
        made.push(node);
        return node;
      },
      getElementById: () => null,
      querySelector: () => null,
      querySelectorAll: () => [],
      head: { append() {} },
      body: { append() {}, addEventListener() {}, removeEventListener() {} },
    };
    globalThis.fetch = async (url) => {
      const path = String(url).replace(/^https?:\/\/[^/]+\/play\//, '').replace(/\?.*$/, '');
      const file = new URL(`../public/${path}`, import.meta.url);
      if (!existsSync(file)) return { ok: false, status: 404, headers: { get: () => null }, json: async () => null };
      const body = readFileSync(file, 'utf8');
      return { ok: true, status: 200, headers: { get: () => null }, json: async () => JSON.parse(body), text: async () => body };
    };
    setHallFeatures(true);
  });

  after(() => {
    setHallDemo(null);
    resetHallSocial();
    resetGroupHallStreet();
    for (const [k, v] of Object.entries(saved)) globalThis[k] = v;
  });

  function makeEngine() {
    const gatedF = hallGatedFeature(F);
    const e = {
      mode: 'solo',
      streetTsid: HALL_STREET_JOBS[692].tsid,
      PIXI: testPixi,
      entityLayer: new Display(),
      inv: {},
      pc: { currants: 0 },
      player: { x: 750, y: 620 },
      targets: [],
      toasts: [],
      setData() {},
      toast(t) { e.toasts.push(t); },
      pushActivity() {},
      playSound() {},
      snapCamera() {},
      save() {},
      updateHud() {},
      homeContext: () => ({ inHome: false }),
      query(hook, ...args) {
        if (hook === 'groupHallLibrary') return 'built';
        if (hook === 'groupHallOwner') return args[0] === '692' ? { owned: true, group: { id: 1, name: 'Doon-Doon-Doon' } } : null;
        if (hook === 'groupHallLotSpot') return args[0] === '692' ? { x: 3250, y: 914 } : null;
        if (typeof gatedF[hook] === 'function') {
          const v = gatedF[hook](...args);
          if (v != null) return v;
        }
        return null;
      },
      enterScene(scene) {
        e.streetTsid = scene.tsid;
        e.entityLayer = new Display();
        e.targets = [];
        e.player.x = scene.spawn.x;
        e.player.y = scene.spawn.y;
      },
      register(t) { e.targets.push(t); return t; },
      unregister(t) { e.targets = e.targets.filter((x) => x !== t); },
      async enter() { return true; },
    };
    return e;
  }

  const textOf = (n) => [n.textContent, ...(n.children || []).map((c) => (typeof c === 'string' ? c : ''))].join('');

  it('each piece row steps it toward the wall and toward you, through undo, and labels the draw order In front / Behind', async () => {
    setHallDemo('?halldemo=built');
    const e = makeEngine();
    const api = hallSocialApi(e);
    assert.equal(await api.enterRoom('692', 'lot'), true);
    assert.equal(api.decorate(), true);
    const deco = () => made.filter((n) => n.attrs['data-hall-deco'] === '').at(-1);
    const btn = (attr, val) => deco().all().find((n) => n.attrs[attr] === val);
    const bench = hallSocialState().room.placed.find((p) => p.classTsid === 'hall_furniture_bench');
    const platOf = () => hallSocialState().room.placed.find((p) => p.id === bench.id).plat;
    assert.equal(platOf(), 'front', 'the demo room sets the bench at the front');

    const wall = btn('data-hall-depth', `wall:${bench.id}`);
    const near = btn('data-hall-depth', `near:${bench.id}`);
    assert.ok(wall && near, 'both depth buttons on the bench row');
    assert.equal(textOf(wall), HALL_TEXT.towardWall);
    assert.equal(textOf(near), HALL_TEXT.towardYou);
    assert.equal(near.disabled, true, 'at the front already');
    assert.notEqual(wall.disabled, true);
    assert.equal(textOf(btn('data-hall-forward', String(bench.id))), 'In front');
    assert.equal(textOf(btn('data-hall-back', String(bench.id))), 'Behind');

    wall.fire('click');
    await wait();
    assert.equal(platOf(), 'chair', 'a step toward the wall');
    btn('data-hall-depth', `wall:${bench.id}`).fire('click');
    await wait();
    assert.equal(platOf(), 'bookshelf');
    assert.equal(btn('data-hall-depth', `wall:${bench.id}`).disabled, true, 'at the wall: off');
    assert.equal(await api.depth(bench.id, 1), true);
    assert.equal(platOf(), 'chair', 'a step toward you');
    assert.equal(api.arrange('state').undo, 3, 'each step is a move to undo');
    assert.equal(await api.arrange('undo'), true);
    assert.equal(platOf(), 'bookshelf');
  });

  it('the store heading no longer reads as the player\'s own furniture', async () => {
    const heads = made.filter((n) => n.tagName === 'H3').map(textOf);
    assert.ok(heads.includes('Stored in this room'), heads.join(' | '));
    assert.ok(!heads.some((t) => /own furniture/.test(t)), heads.join(' | '));
    assert.equal(HALL_TEXT.decorateStore, 'Stored in this room');
  });
});
