/**
 * #1026 (a player, 2026-12-05): on a friend's home street she could not see a way to their apartment. The
 * trip was there (#1024), but only as the second row of their house door's menu, and the small tower
 * over the door (the sign that they hold one) was a picture only: hovering it said nothing, clicking it
 * did nothing.
 *
 * Glitch had no apartments (ours, inventions friend-apartment-door), so this matches our own Tower on a
 * friend's street (neighbours-mp-feature CLASS_TOWER: hovered, it names itself; clicked, a menu of one
 * verb, Enter): the mark is a thing of its own, "<name>'s apartment" over the apartment's address, and
 * its one verb is the door's "Go to <name>'s apartment" (lane auditfix, Austin 2026-12-11).
 *
 * Run: node --test tests/friend-apartment-mark-1026.test.js
 */
import assert from 'node:assert/strict';
import { after, before, describe, it } from 'node:test';

import { APT_MARK_CLASS, homeStreetMpFeature, VISIT_DOOR_CLASS } from '../public/js/features/home-street-mp-feature.js?v=efe54bc9';
import { homesFeature } from '../public/js/features/homes-feature.js?v=91b5f14a';
import { visitSceneTsid } from '../public/js/neighbours-mp.js?v=e91c3148';
import { spriteWorldHitBox, pointInHitBox } from '../public/js/pick.js?v=634401b1';
import { Display, FakeEl, fakePixi } from './fake-scene.js';

const wait = (ms = 0) => new Promise((r) => setTimeout(r, ms));
const GT2 = 'GDOBRNDMU2V2Q34'; // Gregarious Towers, floor 2
const ME = { id: 1, name: 'Bo' };
const NUB = { id: 7, name: 'Bess' };
const NUB_VIEW = { owner: NUB, home: { owned: true, style: 'meadow' }, homes: { decor: { placed: [] }, cult: { items: [] } }, key: false, pass: '', random: false, butler: null };
const FRIENDS = [{ position: 0, id: 9, name: 'Cy' }];

describe('#1026: the apartment mark over a friend\'s door is a thing to hover and click, as their Tower is', () => {
  const saved = {};
  let engine;
  let answers;
  let registered;
  const went = [];
  const door = { x: 1400, y: 870, height: 162 };

  before(() => {
    for (const k of ['document', 'fetch', 'groddleHomeStreet', 'GRODDLE_MP_BOOT', 'PIXI']) saved[k] = globalThis[k];
    globalThis.document = { baseURI: 'https://groddle.localhost/', createElement: (t) => new FakeEl(t), createTextNode: (t) => ({ text: t }), head: new FakeEl('head'), body: new FakeEl('body'), getElementById: () => null, querySelector: () => null };
    globalThis.GRODDLE_MP_BOOT = { nonce: 'abcdef0123' };
    globalThis.PIXI = fakePixi;
    answers = {};
    registered = [];
    globalThis.fetch = async (url) => {
      const path = String(url).replace('https://groddle.localhost/wp-json/groddle/v1/', '');
      const out = answers[path] || {};
      return { status: 200, ok: true, headers: { get: () => null }, json: async () => out };
    };
    const client = { state: 'online', me: ME, on: () => () => {}, send: () => true };
    const entityLayer = new Display();
    const data = {};
    engine = {
      mode: 'multiplayer',
      started: true,
      PIXI: fakePixi,
      entityLayer,
      data,
      streetTsid: 'GLI32N0F1UD114O',
      player: { x: 100, y: 870 },
      inv: [],
      pc: { name: ME.name, currants: 100000 },
      query: (hook, ...args) => {
        if (hook === 'realtimeClient') return client;
        if (hook === 'friendApartmentGo') { went.push(args[0]); return true; }
        return null;
      },
      param: () => null,
      homeContext: () => ({ inHome: false, room: 'street', style: 'meadow' }),
      setData(k, v) { data[k] = v; },
      toast() {},
      pushActivity() {},
      achievement() {},
      save() {},
      register(t) { registered.push(t); return t; },
      unregister(t) { registered = registered.filter((r) => r !== t); },
      clear() {
        for (const s of [...entityLayer.children]) entityLayer.removeChild(s);
        registered = [];
        homesFeature.onStreetClear(engine);
        homeStreetMpFeature.onStreetClear(engine);
      },
    };
    homeStreetMpFeature.onTick(16, 1, engine);
  });

  after(() => {
    for (const [k, v] of Object.entries(saved)) {
      if (v === undefined) delete globalThis[k];
      else globalThis[k] = v;
    }
  });

  async function visitNub(apartment) {
    answers = { [`homes/${NUB.id}/street`]: { signpost: FRIENDS, poles: [], restores: [], sales: [], quarter: null, apartment } };
    engine.clear();
    engine.streetTsid = visitSceneTsid(NUB.id, 'street');
    assert.equal(homeStreetMpFeature.homeStreetVisit({ owner: NUB.id, name: NUB.name, room: 'street', key: false, view: NUB_VIEW, spots: { door } }, engine), true);
    await wait(5);
  }

  const markTargets = () => registered.filter((t) => t.classId === APT_MARK_CLASS);

  it('they hold an apartment: the mark is a target named for it, over its address', async () => {
    await visitNub({ street: GT2, lot: 260 });
    const [t] = markTargets();
    assert.ok(t, 'the mark is registered');
    assert.equal(markTargets().length, 1);
    assert.equal(t.label, "Bess' apartment");
    assert.equal(t.subtitle, '260 Gregarious Towers');
    assert.equal(t.sprite.label, 'apartment-mark');
    assert.equal(t.featureId, homeStreetMpFeature.id);
  });

  it('its one verb is the door\'s apartment row, and it takes you to their door', async () => {
    await visitNub({ street: GT2, lot: 260 });
    const [t] = markTargets();
    const verbs = homeStreetMpFeature.verbsFor(t);
    const door = homeStreetMpFeature.extraVerbs({ classId: VISIT_DOOR_CLASS, state: { owner: NUB.id } });
    assert.deepEqual(verbs, door, 'the same row as the house door\'s');
    assert.deepEqual(verbs.map((v) => [v.id, v.label, v.enabled]), [['go_apartment', "Go to Bess' apartment", true]]);
    went.length = 0;
    assert.equal(homeStreetMpFeature.runVerb(t, 'go_apartment'), true);
    assert.deepEqual(went, [{ street: GT2, lot: 260 }]);
  });

  it('the pointer finds it: a box round the small picture, clear of the door under it', async () => {
    await visitNub({ street: GT2, lot: 260 });
    const [t] = markTargets();
    // A real PIXI Container has no anchor (the fake's is 0,0): pick.js takes its bottom middle.
    const { x, y, _worldHitW, _worldHitH, _worldHitBelow } = t.sprite;
    const box = spriteWorldHitBox({ x, y, _worldHitW, _worldHitH, _worldHitBelow });
    assert.ok(box, 'a hit box although the picture loads late');
    assert.ok(pointInHitBox(box, door.x, t.sprite.y - 20), 'the picture\'s middle');
    assert.ok(box.bottom < door.y - door.height, 'the door\'s own top is the door\'s');
  });

  it('no apartment (or a hidden one, which the site keeps back): no mark, nothing to click', async () => {
    for (const apt of [null, undefined, { street: 'GQRMM1100BLOCK1', lot: 1105 }]) {
      await visitNub(apt);
      assert.equal(markTargets().length, 0, JSON.stringify(apt));
    }
  });
});
