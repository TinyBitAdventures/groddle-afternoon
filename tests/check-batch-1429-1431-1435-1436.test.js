/**
 * Regression tests for batch #1429, #1431, #1435, #1436:
 * - #1429: Harvest wear must hit only the exact harvested garden, never an adjacent untouched garden.
 * - #1431: Chats list tab must open at top, resist ResizeObserver end-snapping, and preserve scroll position.
 * - #1435: Hungover buff uses buff-debuff.svg and icon-less non-debuffs use buff-none.svg (never apple.webp).
 * - #1436: Visitor Tower elevator transition passes type 'tower' and customName to runStreetTransition.
 */
import assert from 'node:assert/strict';
import { after, before, beforeEach, describe, it } from 'node:test';
import { existsSync, readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

import { Display, FakeEl as SceneFakeEl, chain, fakePixi } from './fake-scene.js';
import { memoryStore, page } from './social-fake-dom.js';
import { createNotifier } from '../public/js/notify.js?v=93a427f6';
import { mountSocialDrawer } from '../public/js/ui/social-drawer.js?v=858b398e';
import { applyBuff, createBuffState } from '../public/js/buffs.js?v=bcf84ea1';
import { getBuffCatalog, loadContentCatalogsFromDir } from '../public/js/content-catalogs.js?v=17d2782c';
import { polCardTitle } from '../public/js/screen-fx.js?v=f86acb97';

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..');
const PUBLIC = join(ROOT, 'public');
const read = (p) => readFileSync(join(ROOT, p), 'utf8');

// ---------------------------------------------------------------------------
// #1429: Harvest wear targets only the harvested garden
// ---------------------------------------------------------------------------
describe('#1429: harvest wear hits only the exact harvested garden', () => {
  const saved = {};
  let homesFeature;
  let gardenItemFor;
  let createGarden;
  let testPixi;

  before(async () => {
    for (const k of ['PIXI', 'Image', 'document', 'fetch']) saved[k] = globalThis[k];
    class FakeSource { constructor() { this.destroyed = false; } emit() {} resize() { return true; } update() {} on() {} once() {} off() {} }
    class FakeTexture { constructor(o = {}) { this.source = o.source || new FakeSource(); this.label = o.label || ''; this.destroyed = false; } }
    FakeTexture.EMPTY = new FakeTexture();
    FakeTexture.from = () => new FakeTexture();
    class FakeTexSprite extends Display { constructor(texture) { super(); this.texture = texture; } }
    testPixi = new Proxy({ ImageSource: FakeSource, Texture: FakeTexture, Sprite: FakeTexSprite, Rectangle: class { constructor(x, y, w, h) { Object.assign(this, { x, y, w, h }); } } }, {
      get: (t, k) => (k in t ? t[k] : fakePixi[k]),
    });
    globalThis.PIXI = testPixi;
    globalThis.Image ??= class { set src(_) {} };
    globalThis.document = {
      baseURI: 'https://groddle.localhost/',
      createElement: (t) => new SceneFakeEl(t),
      createTextNode: (t) => ({ text: t }),
      head: new SceneFakeEl('head'),
      body: new SceneFakeEl('body'),
      getElementById: () => null,
      querySelector: () => null,
    };
    globalThis.fetch = async (url) => {
      const path = String(url).split('?')[0].replace(/^.*?assets\//, 'assets/');
      try {
        const body = readFileSync(join(PUBLIC, path), 'utf8');
        return { ok: true, status: 200, json: async () => JSON.parse(body), text: async () => body };
      } catch {
        return { ok: false, status: 404, json: async () => null, text: async () => '' };
      }
    };
    ({ homesFeature, gardenItemFor } = await import('../public/js/features/homes-feature.js?v=cd4ff4f8'));
    ({ createGarden } = await import('../public/js/garden.js?v=49cc118d'));
  });

  after(() => {
    for (const [k, v] of Object.entries(saved)) {
      if (v === undefined) delete globalThis[k];
      else globalThis[k] = v;
    }
  });

  function homeEngine(playerX = 800) {
    const gardens = [];
    const base = {
      mode: 'solo',
      PIXI: testPixi,
      entityLayer: new Display(),
      fxLayer: new Display(),
      param: () => null,
      save() {},
      setData() {},
      toast() {},
      playSound() {},
      pushActivity() {},
      refreshHomeScene() {},
      inv: {},
      player: { x: playerX, y: 600 },
      homeContext: () => ({ inHome: true, owned: true, room: 'street', style: 'meadow' }),
      homeOwned: () => true,
      register: (t) => t,
      unregister() {},
      query: () => null,
      streetSlot: () => ({}),
      spawnGarden: (opts) => {
        const g = opts.garden || createGarden({ cols: opts.cols, rows: opts.rows, gardenType: opts.gardenType });
        const e = { classId: 'garden_new', sprite: { x: opts.x, y: opts.y }, state: { garden: g }, opts };
        gardens.push(e);
        return e;
      },
      gardens,
    };
    return new Proxy(base, { get: (t, k) => (k in t ? t[k] : typeof k === 'symbol' ? undefined : chain) });
  }

  function enterStreetWithGardens(items) {
    const eng = homeEngine(0);
    homesFeature.restore({
      owned: true,
      cult: { nextId: items.length + 1, items, gardens: {} },
    }, eng);
    const scene = homesFeature.homeScene('street', eng);
    scene.spawnTargets();
    scene.enter();
    return eng;
  }

  it('harvesting an Herb Garden while standing closer to a Crop Garden wears ONLY the Herb Garden', () => {
    const eng = enterStreetWithGardens([
      { id: 1, protoClass: 'proto_crop_garden_small', endClass: 'garden_new', rx: -520, wear: 0, depleted: false },
      { id: 2, protoClass: 'proto_herb_garden_small', endClass: 'garden_herb', rx: -260, wear: 0, depleted: false },
    ]);
    eng.player.x = eng.gardens[0].sprite.x; // standing right on top of the Crop Garden

    const st = homesFeature._state().cult;
    const cropItem = st.items.find((r) => r.id === 1);
    const herbItem = st.items.find((r) => r.id === 2);
    const herbGarden = st.gardens[2];
    assert.ok(herbGarden, 'herb garden state registered');
    assert.equal(gardenItemFor(st, herbGarden)?.id, 2);

    homesFeature.onEvent('herb_harvest:hairball_flower', 2, eng, { garden: herbGarden });

    assert.equal(cropItem.wear, 0, 'adjacent Crop Garden must take zero wear');
    assert.equal(herbItem.wear, 1, 'harvested Herb Garden takes 1 wear');
  });

  it('two adjacent Crop Gardens wear ONLY the harvested one even when standing on the other', () => {
    const eng = enterStreetWithGardens([
      { id: 1, protoClass: 'proto_crop_garden_small', endClass: 'garden_new', rx: -520, wear: 0, depleted: false },
      { id: 2, protoClass: 'proto_crop_garden_small', endClass: 'garden_new', rx: -260, wear: 0, depleted: false },
    ]);
    eng.player.x = eng.gardens[0].sprite.x; // standing on Crop Garden 1

    const st = homesFeature._state().cult;
    const crop1 = st.items.find((r) => r.id === 1);
    const crop2 = st.items.find((r) => r.id === 2);
    const garden2 = st.gardens[2];
    assert.ok(garden2);

    homesFeature.onEvent('garden_harvest:onion', 3, eng, { garden: garden2 });

    assert.equal(crop1.wear, 0, 'untouched Crop Garden 1 must take zero wear');
    assert.equal(crop2.wear, 1, 'harvested Crop Garden 2 takes 1 wear');
  });

  it('harvesting a non-home garden wears neither garden on the home yard', () => {
    const eng = enterStreetWithGardens([
      { id: 1, protoClass: 'proto_crop_garden_small', endClass: 'garden_new', rx: -520, wear: 0, depleted: false },
      { id: 2, protoClass: 'proto_herb_garden_small', endClass: 'garden_herb', rx: -260, wear: 0, depleted: false },
    ]);
    eng.player.x = eng.gardens[0].sprite.x;

    const st = homesFeature._state().cult;
    const foreignGarden = createGarden({ cols: 4, rows: 3, gardenType: 'herb' });
    assert.equal(gardenItemFor(st, foreignGarden), null);

    homesFeature.onEvent('herb_harvest:rookswort', 1, eng, { garden: foreignGarden });

    assert.equal(st.items[0].wear, 0);
    assert.equal(st.items[1].wear, 0);
  });

  it('legacy fallback without detail.garden filters by gardenType so herb harvests never wear a crop garden', () => {
    const eng = enterStreetWithGardens([
      { id: 1, protoClass: 'proto_crop_garden_small', endClass: 'garden_new', rx: -520, wear: 0, depleted: false },
      { id: 2, protoClass: 'proto_herb_garden_small', endClass: 'garden_herb', rx: -260, wear: 0, depleted: false },
    ]);
    eng.player.x = eng.gardens[0].sprite.x; // standing on Crop Garden, 260px from Herb Garden

    const st = homesFeature._state().cult;
    homesFeature.onEvent('herb_harvest:hairball_flower', 1, eng);
    assert.equal(st.items[0].wear, 0, 'Crop Garden must not be worn by herb_harvest');
    assert.equal(st.items[1].wear, 1, 'Herb Garden takes wear');

    eng.player.x = eng.gardens[1].sprite.x; // standing on Herb Garden
    homesFeature.onEvent('garden_harvest:cabbage', 1, eng);
    assert.equal(st.items[0].wear, 1, 'Crop Garden takes wear');
    assert.equal(st.items[1].wear, 1, 'Herb Garden must not be worn by garden_harvest');
  });

  it('game.js and master-garden-feature.js pass { garden } detail on harvest events', () => {
    const game = read('public/game.js');
    assert.match(game, /const gardenDetail = \{ garden: result\.gardenTarget\?\.state\?\.garden \|\| target\?\.state\?\.garden \};[\s\S]{0,200}applyAchievementProgress\(achieveState, row\.event, row\.amount, pc, gardenDetail\)/);
    assert.match(game, /const gardenDetail = \{ garden: activeGarden \};[\s\S]{0,160}applyAchievementProgress\(achieveState, row\.event, row\.amount, pc, gardenDetail\)/);
    const mg = read('public/js/features/master-garden-feature.js');
    assert.match(mg, /const gardenDetail = \{ garden \};[\s\S]{0,260}engine\.achievement\?\.\(`\$\{counter\}:\$\{label\}`, n, gardenDetail\);[\s\S]{0,260}engine\.achievement\?\.\(`\$\{garden\.gardenType === 'herb' \? 'herb_harvest' : 'garden_harvest'\}:\$\{cropId\}`, qty, gardenDetail\);/);
  });
});

// ---------------------------------------------------------------------------
// #1431: Chats list tab opens at top and preserves user scroll position
// ---------------------------------------------------------------------------
describe('#1431: Chats tab scroll position', () => {
  const saved = {};
  let resizeCallbacks = [];

  before(() => {
    for (const k of ['document', 'addEventListener', 'innerWidth', 'groddleSocial', 'groddleRealtime', 'groddleBuddies', 'CSS', 'requestAnimationFrame', 'ResizeObserver']) {
      saved[k] = globalThis[k];
    }
    globalThis.CSS = { escape: (s) => s };
    globalThis.requestAnimationFrame = (fn) => fn();
    globalThis.ResizeObserver = class {
      constructor(cb) { this.cb = cb; }
      observe() { resizeCallbacks.push(this.cb); }
      disconnect() {}
    };
  });

  after(() => {
    for (const [k, v] of Object.entries(saved)) {
      if (v === undefined) delete globalThis[k];
      else globalThis[k] = v;
    }
  });

  beforeEach(() => {
    resizeCallbacks = [];
  });

  it('opens Chats at scrollTop 0, resists ResizeObserver end-snapping, preserves scroll on re-render, and returns from DM at top', () => {
    const p = page();
    globalThis.document = p.doc;
    globalThis.addEventListener = () => {};
    let clock = new Date(2026, 9, 29, 9, 31).getTime();
    let drawer = null;
    const notifier = createNotifier({ now: () => clock, clock: () => clock, onChange: () => drawer?.update() });
    drawer = mountSocialDrawer({
      root: p.game,
      dock: p.dock,
      notifier,
      mode: 'multiplayer',
      storage: memoryStore(),
      width: () => 1440,
      canChat: () => true,
      streetName: () => 'Hechey Track',
    });

    // Seed several DM conversations so the Chats list is scrollable.
    for (let i = 1; i <= 12; i += 1) {
      drawer.channel(`im:${i}`, { label: `Glitch ${i}`, section: 'private', note: 'Buddy' });
      drawer.push(`im:${i}`, { name: `Glitch ${i}`, text: `Hello ${i}`, at: clock + i * 1000 });
    }

    const log = p.dock.querySelector('[data-social-log]');
    log.scrollHeight = 1200;
    log.clientHeight = 300;
    log.scrollTop = 900; // simulate being at bottom of Local/Activity log before switching

    // 1. Selecting Chats opens at top (scrollTop === 0)
    drawer.select('chats');
    assert.equal(drawer.tab, 'chats');
    assert.equal(log.scrollTop, 0, 'Chats tab must open at scrollTop 0');

    // 2. ResizeObserver firing (e.g. compose hiding / window resize) must not snap Chats to bottom
    for (const cb of resizeCallbacks) cb();
    assert.equal(log.scrollTop, 0, 'ResizeObserver must keep Chats at scrollTop 0');

    // 3. User scrolls partway down; incoming message re-renders Chats list without jumping
    log.scrollTop = 180;
    log.dispatch('scroll', {});
    drawer.push('im:2', { name: 'Glitch 2', text: 'New message while reading Chats', at: clock + 20_000 });
    assert.equal(log.scrollTop, 180, 'Re-rendering Chats list must preserve user scrollTop');
    for (const cb of resizeCallbacks) cb();
    assert.equal(log.scrollTop, 180, 'ResizeObserver must preserve user scrollTop on Chats');

    // 4. Open a DM thread -> DM jumps to bottom; click Back to Chats -> returns to top (0)
    drawer.select('im:1');
    assert.equal(log.scrollTop, 1200, 'DM conversation opens at newest line');
    const backBtn = p.dock.querySelector('[data-social-back]');
    assert.ok(backBtn, 'back button exists');
    backBtn.dispatch('click', {});
    assert.equal(drawer.tab, 'chats');
    assert.equal(log.scrollTop, 0, 'Returning from DM via back() must open Chats at top');
    for (const cb of resizeCallbacks) cb();
    assert.equal(log.scrollTop, 0, 'ResizeObserver after back() must not jump Chats to bottom');
  });
});

// ---------------------------------------------------------------------------
// #1435: Hungover debuff icon and no Apple fallback for icon-less buffs
// ---------------------------------------------------------------------------
describe('#1435: buffIconUrl uses debuff icon for Hungover and buff-none.svg for icon-less buffs', () => {
  let buffIconUrl;

  before(async () => {
    await loadContentCatalogsFromDir(join(PUBLIC, 'assets/content'));
    const game = read('public/game.js');
    const start = game.indexOf('function buffIconUrl(row) {');
    assert.ok(start > 0, 'buffIconUrl found in game.js');
    const end = game.indexOf('\n}\n', start) + 2;
    const src = game.slice(start, end);
    buffIconUrl = new Function(`${src}; return buffIconUrl;`)();
  });

  it('returns assets/ui/buff-debuff.svg for buff_hungover (never apple.webp)', () => {
    const res = applyBuff(createBuffState(), 'buff_hungover', { energy: 80, mood: 80 }, Date.now());
    assert.ok(res.ok);
    assert.equal(buffIconUrl(res.buff), 'assets/ui/buff-debuff.svg');
    // Also when called from chipImg.onerror fallback shape ({ def: { ...row.def, itemClass: null } })
    assert.equal(buffIconUrl({ def: { ...res.buff.def, itemClass: null } }), 'assets/ui/buff-debuff.svg');
    assert.ok(existsSync(join(PUBLIC, 'assets/ui/buff-debuff.svg')));
  });

  it('returns assets/ui/buff-none.svg for other itemClass: null, isDebuff: false buffs (never apple.webp)', () => {
    assert.ok(existsSync(join(PUBLIC, 'assets/ui/buff-none.svg')));
    let checked = 0;
    for (const [id, def] of Object.entries(getBuffCatalog())) {
      if (def.itemClass || def.isDebuff || id === 'buff_hungover') continue;
      const res = applyBuff(createBuffState(), id, { energy: 100, mood: 100 }, Date.now());
      if (!res.ok) continue;
      const url = buffIconUrl(res.buff);
      assert.notEqual(url, 'assets/sprites/icons/apple.webp', `${id} must not use apple.webp`);
      if (!res.buff.sourceItem) {
        assert.equal(url, 'assets/ui/buff-none.svg', `${id} must use buff-none.svg`);
        checked += 1;
      }
    }
    assert.ok(checked > 0, `checked ${checked} icon-less non-debuffs`);
  });
});

// ---------------------------------------------------------------------------
// #1436: Visitor Tower elevator transition shows Tower and custom Tower name
// ---------------------------------------------------------------------------
describe('#1436: visitor Tower transition passes type tower and customName', () => {
  it('neighbours-mp-feature.js sets pol.type to tower and includes customName for room === tower', () => {
    const src = read('public/js/features/neighbours-mp-feature.js');
    assert.match(src, /const polType = room === 'street' \? 'exterior' : room === 'tower' \? 'tower' : 'interior';/);
    assert.match(src, /const customName = room === 'tower' \? String\(tower\?\.name \|\| ''\)\.trim\(\) : '';/);
    assert.match(src, /pol:\s*Object\.assign\(cardDoor\(room, through\), \{\s*type:\s*polType,\s*ownerName:\s*visit\.name,\s*\.\.\.\(customName \? \{ customName \} : \{\}\)/);
  });

  it('polCardTitle renders Entering Wholly Unremarkable (flask’s Tower) and Entering flask’s Tower', () => {
    const named = polCardTitle({ type: 'tower', ownerName: 'flask', customName: 'Wholly Unremarkable' });
    assert.deepEqual(named, {
      entering: 'Entering',
      name: 'Wholly Unremarkable',
      street: '(flask\u2019s Tower)',
    });

    const unnamed = polCardTitle({ type: 'tower', ownerName: 'flask' });
    assert.deepEqual(unnamed, {
      entering: 'Entering',
      name: 'flask\u2019s',
      street: 'Tower',
    });

    // House and Home Street remain unchanged
    assert.equal(polCardTitle({ type: 'interior', ownerName: 'flask' }).street, 'House');
    assert.equal(polCardTitle({ type: 'exterior', ownerName: 'flask' }).street, 'Home Street');
  });
});
