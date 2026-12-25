/**
 * Regression tests for visitor home-animal labels in features/yard-verbs-mp-feature.js:
 * 1. drawAnimal formats named pets with namedAnimalLabel ("A Piggy Named Dr Milkshake")
 *    and word-filters userName via filterText, matching animal-husbandry-feature.js,
 *    quarter-pets-mp-feature.js and street-objects-feature.js.
 * 2. refreshVisit updates target.label (and clears removed userName / refreshes an open
 *    verb menu) live when the owner renames a pet while a visitor is present in any home
 *    place (street, back yard, treehouse, apartment).
 */
import assert from 'node:assert/strict';
import { describe, it } from 'node:test';

function fakePixi() {
  class Base {
    constructor() {
      this.destroyed = false;
      this.scale = { set() {} };
      this.anchor = { set() {} };
      this.children = [];
    }
    destroy() { this.destroyed = true; }
    on() { return this; }
    once() { return this; }
    off() { return this; }
    emit() { return true; }
    addChild(c) { this.children.push(c); return c; }
  }
  class Texture extends Base {
    constructor(o = {}) { super(); this.source = o.source; this.height = 210; }
  }
  Texture.EMPTY = new Texture();
  class ImageSource extends Base { resize() { return true; } update() {} }
  class Sprite extends Base { constructor(tex) { super(); this.texture = tex; this.x = 0; this.y = 0; } }
  class AnimatedSprite extends Sprite { play() {} gotoAndPlay() {} gotoAndStop() {} }
  class Rectangle { constructor(x, y, w, h) { Object.assign(this, { x, y, w, h }); } }
  return { Texture, ImageSource, Sprite, AnimatedSprite, Container: Base, Rectangle };
}

async function waitFor(fn, tries = 40) {
  for (let i = 0; i < tries; i += 1) {
    if (fn()) return true;
    await new Promise((r) => setTimeout(r, 5));
  }
  return false;
}

describe('visitor home-animal labels (yard-verbs-mp-feature)', () => {
  it('formats named animals with namedAnimalLabel + word filter and refreshes target.label live on rename', async () => {
    const realPixi = globalThis.PIXI;
    const realImage = globalThis.Image;
    const realDoc = globalThis.document;
    const realFetch = globalThis.fetch;

    globalThis.PIXI = fakePixi();
    globalThis.Image = class { set src(v) { this._src = v; } };
    globalThis.document = { baseURI: 'http://groddle.test/', createElement: () => ({ getContext() {} }) };

    let streetYard = {
      owner: 7,
      name: 'Kit',
      patches: [],
      animals: [
        { id: 'a1', classId: 'npc_piggy', x: 500, homeX: 500, state: { userName: 'Dr Milkshake', mood: 1, hunger: 0 } },
        { id: 'a2', classId: 'npc_chicken', x: 650, homeX: 650, state: {} },
        { id: 'a3', classId: 'npc_butterfly', x: 800, homeX: 800, state: { userName: 'Dr fuck' } },
      ],
      mine: {},
    };
    let treehouseYard = {
      owner: 7,
      name: 'Kit',
      place: 'treehouse',
      patches: [],
      animals: [
        { id: 't:a4', classId: 'npc_piggy', x: 420, homeX: 420, state: { userName: 'Dr Milkshake', mood: 2, hunger: 0 } },
      ],
      mine: {},
    };

    globalThis.fetch = async (url) => {
      const u = String(url);
      const body = /homes\/7\/yard\?place=treehouse/.test(u)
        ? treehouseYard
        : /homes\/7\/yard/.test(u)
          ? streetYard
          : /homes\/yard/.test(u)
            ? { acts: [] }
            : {};
      return {
        ok: true,
        status: 200,
        headers: { get: () => null },
        json: async () => JSON.parse(JSON.stringify(body)),
        text: async () => '',
      };
    };

    const handlers = {};
    const client = {
      state: 'online',
      me: { id: 9 },
      on: (ev, fn) => { handlers[ev] = fn; },
      send() {},
    };
    const refreshedMenus = [];
    const engine = {
      mode: 'multiplayer',
      started: true,
      streetTsid: 'MPH_7',
      PIXI: globalThis.PIXI,
      entityLayer: { addChild() {} },
      platforms: [{ x1: 0, y1: 600, x2: 3000, y2: 600 }],
      player: { x: 400, y: 600 },
      register: (t) => t,
      unregister() {},
      refreshVerbMenu: (t) => refreshedMenus.push(t),
      query: (k) => (k === 'realtimeClient' ? client : null),
      setData() {},
      toast() {},
      pushActivity() {},
      floatText() {},
      playSound() {},
      refreshPack() {},
      achievement() {},
      save() {},
      homeContext: () => ({ inHome: false }),
      inv: {},
      pc: { energy: 100 },
      learnedSkills: [],
      worldW: 3000,
    };

    try {
      const { yardVerbsMpFeature } = await import('../public/js/features/yard-verbs-mp-feature.js?v=0dd897ef');
      yardVerbsMpFeature.onTick(16, 1, engine);
      assert.ok(await waitFor(() => globalThis.groddleYard?.visit?.animals.size === 3), 'street visit loaded');

      const yardSession = globalThis.groddleYard;
      const pig = yardSession.visit.animals.get('a1');
      const chicken = yardSession.visit.animals.get('a2');
      const butterfly = yardSession.visit.animals.get('a3');

      // 1. Initial drawAnimal labels use namedAnimalLabel + word filter.
      assert.equal(pig.target.label, 'A Piggy Named Dr Milkshake');
      assert.equal(chicken.target.label, 'Chicken');
      assert.equal(butterfly.target.label, 'A Butterfly Named Dr #!@$');

      // 2. Owner renames animals mid-visit: refreshVisit updates target.label live (including word filter and clear).
      streetYard = {
        ...streetYard,
        animals: [
          { id: 'a1', classId: 'npc_piggy', x: 500, homeX: 500, state: { userName: 'Sir Oinks', mood: 1, hunger: 0 } },
          { id: 'a2', classId: 'npc_chicken', x: 650, homeX: 650, state: { userName: 'Clucky' } },
          { id: 'a3', classId: 'npc_butterfly', x: 800, homeX: 800, state: { userName: 'shit' } },
        ],
      };
      refreshedMenus.length = 0;
      handlers['msg:home_refresh']({ owner: 7, what: 'yard' });
      assert.ok(await waitFor(() => pig.target.label === 'A Piggy Named Sir Oinks'), 'live rename refreshed pig label');
      assert.equal(chicken.target.label, 'A Chicken Named Clucky');
      assert.equal(butterfly.target.label, 'A Butterfly Named #!@$');
      assert.ok(refreshedMenus.includes(pig.target), 'open verb menu is refreshed on rename');

      // Clearing userName reverts cleanly back to the species label instead of keeping stale userName.
      streetYard = {
        ...streetYard,
        animals: [
          { id: 'a1', classId: 'npc_piggy', x: 500, homeX: 500, state: { mood: 1, hunger: 0 } },
          { id: 'a2', classId: 'npc_chicken', x: 650, homeX: 650, state: { userName: 'Clucky' } },
          { id: 'a3', classId: 'npc_butterfly', x: 800, homeX: 800, state: {} },
        ],
      };
      await yardSession.refresh();
      assert.equal(pig.state.userName, undefined);
      assert.equal(pig.target.label, 'Piggy');
      assert.equal(butterfly.target.label, 'Butterfly');

      // 3. Same behavior inside another home place (treehouse).
      yardVerbsMpFeature.onStreetClear();
      engine.streetTsid = 'MPH_7_TREE';
      yardVerbsMpFeature.onTick(16, 100, engine);
      assert.ok(await waitFor(() => yardSession.visit?.place === 'treehouse' && yardSession.visit.animals.size === 1), 'treehouse visit loaded');
      const treePig = yardSession.visit.animals.get('a4');
      assert.equal(treePig.target.label, 'A Piggy Named Dr Milkshake');

      treehouseYard = {
        ...treehouseYard,
        animals: [
          { id: 't:a4', classId: 'npc_piggy', x: 420, homeX: 420, state: { userName: 'Lord Bacon', mood: 2, hunger: 0 } },
        ],
      };
      await yardSession.refresh();
      assert.equal(treePig.target.label, 'A Piggy Named Lord Bacon');
    } finally {
      delete globalThis.groddleYard;
      globalThis.fetch = realFetch;
      if (realDoc === undefined) delete globalThis.document;
      else globalThis.document = realDoc;
      if (realImage === undefined) delete globalThis.Image;
      else globalThis.Image = realImage;
      if (realPixi === undefined) delete globalThis.PIXI;
      else globalThis.PIXI = realPixi;
    }
  });
});
