/**
 * Focused regression tests for Jan 1 morning bugs (batch A):
 *  1. #2272: Piggies eating decor food off tables / across animal walls & floors + partial stack refresh
 *  2. #2287: Door Drink flickering/disappearing when other players join/leave the same street
 *  3. #2278: Greeters "New players online" vanishing on startup race or mobile reconnect
 *  4. #2275: iPad/phone Vision Quest softlock ("You can't use Camera Mode right now.") + touch pan & Done button
 *  5. #2198: Operation: Grow landscape phone clipping (fitWhole forwarded + fitMinShare cap omitted)
 *  6. #2283: Unnu Slight (GIFUNGIBHQ1243A) left-corner jump slip under dragon jaw to y=1600
 *
 * Run: node --test tests/jan1-morning-bugs-a.test.js
 */
import { afterEach, beforeEach, describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';

import { GAME_DAY_MS, advanceYard } from '../public/js/animal-husbandry.js?v=09db64ee';
import { animalHusbandryFeature } from '../public/js/features/animal-husbandry-feature.js?v=eb7e431b';
import { animalMoodFeature } from '../public/js/features/animal-mood-feature.js?v=dad8cec5';
import { doorDrinkFeature } from '../public/js/features/door-drink-feature.js?v=a88a742c';
import { greetersFeature } from '../public/js/features/greeters-feature.js?v=c31b9487';
import { questInstancesFeature } from '../public/js/features/quest-instances-feature.js?v=851039bd';
import { room as visionQuestRoom, objectSpot } from '../public/js/quest-rooms/vision-quest.js?v=af112639';
import { LANDSCAPE_PHONE_FIT_MIN_SHARE, landscapePhoneStage, stageFor } from '../public/js/location-view.js?v=8c35a89b';
import { applyStreetFixes, streetFixBarriers, streetFixPlatforms } from '../public/js/street-fixes.js?v=8925ce2e';
import { JUMP_SPEED, NORMAL_BUFF, avatarGround, steerBody, stepAvatar } from '../public/js/avatar-step.js?v=69c3b8bb';
import { barriersScreen, platformsScreen } from '../public/js/street-model.js?v=f049b36b';
import { page } from './social-fake-dom.js';

const ROOT = join(import.meta.dirname, '..');

/* ------------------------------------------------------------------ */
/* 1. #2272 — Piggies decor food, animal walls/floors, partial refresh */
/* ------------------------------------------------------------------ */

describe('#2272 Piggies never eat decor food or food across animal walls/floors', () => {
  it('advanceYard excludes on/decor/float stacks and enforces pen, wall, and floor bounds', () => {
    const t0 = 1_700_000_000_000;
    const hungryPiggy = (extra = {}) => ({
      id: 'p1',
      classId: 'npc_piggy',
      x: 200,
      homeX: 200,
      homeY: 1288,
      state: { hunger: 3, mood: 2, isDaily: 0, hungerAt: t0 + 1000 },
      ...extra,
    });

    // Decor stacks (on table, locked decor, floating) must be ignored even inside the pen.
    const decorStacks = [
      { id: 's1', classTsid: 'apple', count: 5, x: 200, y: 1288, on: 12 },
      { id: 's2', classTsid: 'apple', count: 5, x: 210, y: 1288, on: 0 },
      { id: 's3', classTsid: 'cherry', count: 5, x: 220, y: 1288, decor: true },
      { id: 's4', classTsid: 'carrot', count: 5, x: 230, y: 1288, float: true },
    ];
    const yard1 = { animals: [hungryPiggy()], machines: [] };
    const ev1 = advanceYard(yard1, t0 + 2000, {
      food: { stacks: decorStacks, trees: [], stick: null, pen: true, left: 30, wall: 665, yardFloorY: 1288 },
    });
    assert.equal(ev1.filter((e) => e.type === 'ate').length, 0, 'decor/on/float food is never eaten');
    assert.deepEqual(decorStacks.map((s) => s.count), [5, 5, 5, 5]);

    // Large Alakol pen bounds: food on house side (x >= 665) or upper floor (y = 800) must be ignored.
    const penStacks = [
      { id: 'house', classTsid: 'apple', count: 4, x: 900, y: 1288 },
      { id: 'upper', classTsid: 'apple', count: 4, x: 250, y: 800 },
      { id: 'leftOut', classTsid: 'apple', count: 4, x: 10, y: 1288 },
    ];
    const yard2 = { animals: [hungryPiggy()], machines: [] };
    const ev2 = advanceYard(yard2, t0 + 2000, {
      food: { stacks: penStacks, trees: [], stick: null, pen: true, left: 30, wall: 665, yardFloorY: 1288 },
    });
    assert.equal(ev2.filter((e) => e.type === 'ate').length, 0, 'food outside pen x or on upper floor is ignored');
    assert.deepEqual(penStacks.map((s) => s.count), [4, 4, 4]);

    // Plain ground food inside the pen IS eaten.
    const goodStack = { id: 'penGround', classTsid: 'apple', count: 10, x: 240, y: 1288 };
    const yard3 = { animals: [hungryPiggy()], machines: [] };
    const ev3 = advanceYard(yard3, t0 + 2000, {
      food: { stacks: [...penStacks, goodStack], trees: [], stick: null, pen: true, left: 30, wall: 665, yardFloorY: 1288 },
    });
    assert.equal(ev3.filter((e) => e.type === 'ate').length, 1);
    assert.equal(goodStack.count, 9);

    // Regular house animal wall & floor separation: yard piggy (floor 0, x=200 < wall=600) ignores house-side and floor-1 food.
    const houseFood = { id: 'inside', classTsid: 'apple', count: 3, x: 750, y: 740 };
    const upstairsFood = { id: 'up', classTsid: 'apple', count: 3, x: 200, y: 740, floor: 1 };
    const yard4 = { animals: [hungryPiggy({ homeX: 200, homeY: 740 })], machines: [] };
    const ev4 = advanceYard(yard4, t0 + 2000, {
      food: { stacks: [houseFood, upstairsFood], trees: [], stick: null, wall: 600, yardFloorY: 740 },
    });
    assert.equal(ev4.filter((e) => e.type === 'ate').length, 0);
    assert.equal(houseFood.count, 3);
    assert.equal(upstairsFood.count, 3);
  });

  it('animal-husbandry-feature filters yardFood by pen/wall/floor/decor and calls droppedItemsChanged on partial stack eat (10 -> 9)', () => {
    const t0 = Date.now();
    const slots = new Map();
    let droppedChanged = 0;
    let saves = 0;
    const houseSlot = {
      animals: [
        { id: 'a1', classId: 'npc_piggy', x: 200, homeX: 200, homeY: 1288, state: { hunger: 3, mood: 2, isDaily: 0, hungerAt: t0 - 1000 } },
      ],
      machines: [],
      sticks: [],
      starved: [],
    };
    slots.set('animal-husbandry:RH_HOME_MODEL_1', houseSlot);
    const tableApple = { id: 'd1', classTsid: 'apple', count: 10, x: 200, y: 1288, on: 7 };
    const houseApple = { id: 'd2', classTsid: 'apple', count: 10, x: 900, y: 1288 };
    const upperFloorApple = { id: 'd3', classTsid: 'apple', count: 10, x: 250, y: 760 };
    const penGroundApple = { id: 'd4', classTsid: 'apple', count: 10, x: 300, y: 1288 };

    const engine = {
      mode: 'solo',
      streetTsid: 'RH_HOME_MODEL_1',
      dropTsid: 'RH_HOME_MODEL_1',
      pc: { imaginationUpgrades: [] },
      inv: {},
      droppedItems: {
        version: 1,
        nextId: 5,
        streets: {
          RH_HOME_MODEL_1: [tableApple, houseApple, upperFloorApple, penGroundApple],
        },
      },
      homeContext: () => ({ inHome: true, owned: true }),
      streetSlot(feat, key) {
        const k = `${feat}:${key}`;
        if (!slots.has(k)) slots.set(k, {});
        return slots.get(k);
      },
      streetSlotKeys(feat) {
        const prefix = `${feat}:`;
        return [...slots.keys()].filter((k) => k.startsWith(prefix)).map((k) => k.slice(prefix.length));
      },
      query(name) {
        if (name === 'homeAnimalBounds') return { left: 30, wall: 665, yardFloorY: 1288, pen: true };
        if (name === 'homeAnimalWall') return 665;
        return null;
      },
      droppedItemsChanged() { droppedChanged += 1; },
      save() { saves += 1; },
      pushActivity() {},
      toast() {},
      say() {},
      setData() {},
      param: () => null,
    };

    animalHusbandryFeature.restore({});
    animalHusbandryFeature._advanceHomes(engine);

    assert.equal(tableApple.count, 10, 'table decor apple untouched');
    assert.equal(houseApple.count, 10, 'house-side apple untouched');
    assert.equal(upperFloorApple.count, 10, 'upper-floor apple untouched');
    assert.equal(penGroundApple.count, 9, 'pen ground apple decremented 10 -> 9');
    assert.ok(droppedChanged >= 1, 'droppedItemsChanged called even when stack was NOT pruned (10 -> 9)');
    assert.ok(saves >= 1);
  });

  it('animal-mood-feature ignores on/decor/float stacks in watchDrops and foodStacks', () => {
    const piggySprite = { x: 200, y: 500, vx: 0.4, scale: { x: 1, y: 1 }, destroyed: false };
    const piggyTarget = {
      id: 'p1',
      classId: 'npc_piggy',
      sprite: piggySprite,
      state: { hunger: 4, mood: 2, isDaily: 0, hungerAt: Date.now() + GAME_DAY_MS },
    };
    const stacks = [
      { id: 'tab1', classTsid: 'apple', count: 5, x: 210, y: 500, on: 3 },
      { id: 'dec1', classTsid: 'cherry', count: 5, x: 215, y: 500, decor: true },
      { id: 'flt1', classTsid: 'carrot', count: 5, x: 220, y: 500, float: true },
    ];
    let changed = 0;
    const engine = {
      mode: 'solo',
      started: true,
      streetTsid: 'G_TEST_STREET',
      dropTsid: 'G_TEST_STREET',
      street: { hubId: '58', tsid: 'G_TEST_STREET' },
      platforms: [{ x1: 0, y1: 500, x2: 1000, y2: 500, pcPerm: -1 }],
      interactables: [piggyTarget],
      droppedItems: { version: 1, nextId: 10, streets: { G_TEST_STREET: [] } },
      droppedItemsChanged() { changed += 1; },
      query: () => null,
      setData() {},
      say() {},
      save() {},
      param: () => null,
    };

    animalMoodFeature.onStreetEnter(engine.street, engine);
    // Drop placed decor / table / floating food stacks: watchDrops must NOT send piggy to eat them.
    engine.droppedItems.streets.G_TEST_STREET.push(...stacks);
    animalMoodFeature.onTick(16, Date.now(), engine);
    animalMoodFeature.onTick(16, Date.now() + 200, engine);
    assert.deepEqual(stacks.map((s) => s.count), [5, 5, 5], 'decor food untouched by live piggy');
    assert.equal(changed, 0);

    // Now drop a real ground apple next to the piggy: watchDrops sends piggy to seek it.
    const groundApple = { id: 'gnd1', classTsid: 'apple', count: 2, x: 205, y: 500 };
    engine.droppedItems.streets.G_TEST_STREET.push(groundApple);
    animalMoodFeature.onTick(16, Date.now() + 400, engine);
    // Advance until piggy eats on arrival.
    for (let i = 1; i <= 5; i += 1) {
      animalMoodFeature.onTick(100, Date.now() + 400 + i * 100, engine);
    }
    assert.equal(groundApple.count, 1, 'real ground apple IS eaten by hungry live piggy');
    assert.deepEqual(stacks.map((s) => s.count), [5, 5, 5], 'decor stacks still untouched');
    animalMoodFeature.onStreetClear(engine);
  });
});

/* ------------------------------------------------------------------ */
/* 2. #2287 — Door Drink flickering on roster join/leave              */
/* ------------------------------------------------------------------ */

describe('#2287 Door Drink stays stable on same-street roster updates and resets on disconnect', () => {
  beforeEach(() => doorDrinkFeature._reset());

  it('keeps shared doors when another player joins/leaves the same street, clears on street change or reconnect', () => {
    const A = 'GLI2V0UN7RD1T2J';
    const B = 'GCR10NQRPKJ16H6';
    const listeners = new Map();
    const client = {
      state: 'online',
      me: { id: 7 },
      on(type, fn) { listeners.set(type, [...(listeners.get(type) || []), fn]); },
      send() { return true; },
      emit(type, detail) { for (const fn of listeners.get(type) || []) fn(detail); },
    };
    const data = {};
    const engine = {
      mode: 'multiplayer',
      inv: {},
      player: { x: 500, y: 300 },
      streetTsid: A,
      street: { hubId: '58', bounds: { l: -3000, t: -1000 }, signposts: [] },
      homeContext: () => ({ inHome: false }),
      transientInstance: () => false,
      inScene: () => false,
      pushActivity() {},
      toast() {},
      achievement() {},
      refreshPack() {},
      save() {},
      setData: (k, v) => { data[k] = String(v); },
      travelGate: () => ({ ok: true }),
      param: () => null,
      query: (hook) => (hook === 'realtimeClient' ? client : null),
    };

    doorDrinkFeature.onStreetEnter({}, engine);
    client.emit('roster', { street: A, players: [{ id: 7 }] });
    client.emit('msg:portal_doors', { t: 'portal_doors', street: A, doors: [{ id: 4, x: 120, y: -40, target: { street: B, x: 900, y: -60 } }] });
    assert.deepEqual([...doorDrinkFeature._state().shared.doors.keys()], ['s4']);

    // Another player joins and leaves the same street -> roster fires for A again.
    client.emit('roster', { street: A, players: [{ id: 7 }, { id: 9 }] });
    assert.deepEqual([...doorDrinkFeature._state().shared.doors.keys()], ['s4'], 'doors stay when another player joins');
    client.emit('roster', { street: A, players: [{ id: 7 }] });
    assert.deepEqual([...doorDrinkFeature._state().shared.doors.keys()], ['s4'], 'doors stay when another player leaves');

    // Disconnect resets shared.street so reconnecting to A clears stale doors before fresh portal_doors arrives.
    client.state = 'offline';
    client.emit('state', { state: 'offline' });
    assert.equal(doorDrinkFeature._state().shared.street, '');
    client.state = 'online';
    client.emit('state', { state: 'online' });
    client.emit('roster', { street: A, players: [{ id: 7 }] });
    assert.equal(doorDrinkFeature._state().shared.doors.size, 0, 'stale doors cleared after reconnect roster');

    // Fresh doors arrive, then changing to street B clears them.
    client.emit('msg:portal_doors', { t: 'portal_doors', street: A, doors: [{ id: 5, x: 300, y: -40 }] });
    assert.deepEqual([...doorDrinkFeature._state().shared.doors.keys()], ['s5']);
    engine.streetTsid = B;
    client.emit('roster', { street: B, players: [{ id: 7 }] });
    assert.equal(doorDrinkFeature._state().shared.doors.size, 0, 'changing street clears previous street doors');
  });
});

/* ------------------------------------------------------------------ */
/* 3. #2278 — Greeters "New players online" startup & reconnect race  */
/* ------------------------------------------------------------------ */

describe('#2278 Greeters "New players online" survives startup race and mobile reconnect', () => {
  let prevDoc;
  beforeEach(() => { prevDoc = globalThis.document; globalThis.document = page().doc; });
  afterEach(() => { globalThis.document = prevDoc; greetersFeature._reset(); });

  function rig({ initialGr = '' } = {}) {
    const on = new Map();
    const sent = [];
    const renders = [];
    const client = {
      state: 'online',
      me: { id: 7 },
      on: (t, fn) => { on.set(t, [...(on.get(t) || []), fn]); },
      send: (t, p) => { sent.push({ t, ...p }); return true; },
      frame: (m) => { for (const fn of on.get(`msg:${m.t}`) || []) fn(m); },
      go: (state) => { client.state = state; for (const fn of on.get('state') || []) fn({ state }); },
    };
    const engine = {
      mode: 'multiplayer',
      started: true,
      inv: {},
      query(n) { if (n === 'groupsRender') renders.push(1); return null; },
      setData() {},
      save() {},
      refreshPack() {},
    };
    const site = { greeterState: async () => ({ opted: Boolean(initialGr), graduated: initialGr === 'f', trainee: initialGr === 't', great: 0, meh: 0, eligible: true, why: '', text: '', level: 20, need: 11, barredUntil: 0 }) };
    const s = greetersFeature._session(engine, client, { account: site });
    if (initialGr) client.frame({ t: 'greeter_state', gr: initialGr, muted: true });
    return { s, client, renders, asks: () => sent.filter((m) => m.t === 'greeter_new_players').length };
  }

  it('recovers when People > Groups opens before msg:greeter_state arrives, and clears on opt-out', () => {
    const t = rig({ initialGr: '' });
    assert.equal(t.s.newPlayers(), null, 'null before greeter_state');
    assert.equal(t.asks(), 0);
    const rendersBefore = t.renders.length;

    // Server sends greeter_state after channels_watch completes.
    t.client.frame({ t: 'greeter_state', gr: 'f', muted: true });
    assert.ok(t.renders.length > rendersBefore, 'groupsRender triggered when gr becomes truthy');
    assert.equal(t.asks(), 1, 'greeter_new_players requested immediately after startup race');

    t.client.frame({ t: 'greeter_new_players', players: [{ id: 12, name: 'Pip', level: 2 }] });
    const list = t.s.newPlayers();
    assert.equal(list.count, 1);

    // Opting out (gr -> '') clears fresh and re-renders.
    const rendersOptOut = t.renders.length;
    t.client.frame({ t: 'greeter_state', gr: '', muted: true });
    assert.ok(t.renders.length > rendersOptOut);
    assert.equal(t.s.newPlayers(), null);
  });

  it('re-asks and triggers groupsRender on mobile reconnect and recovers via tickNew after channels_watch race', () => {
    const t = rig({ initialGr: 'f' });
    assert.equal(t.s.newPlayers(), null);
    assert.equal(t.asks(), 1, 'initial request sent');

    // Simulate channels_watch race: initial request got no answer (fresh is still null).
    // tickNew after throttle interval recovers without needing freshRow.isConnected.
    t.s.tickNew(Date.now() + 25_000);
    assert.equal(t.asks(), 2, 'tickNew retries when initial request raced channels_watch');

    // Server finally answers.
    t.client.frame({ t: 'greeter_new_players', players: [{ id: 9, name: 'Lulu', level: 3 }] });
    const list = t.s.newPlayers();
    assert.equal(list.count, 1);

    // Mobile disconnect + reconnect.
    const asksBefore = t.asks();
    const rendersBefore = t.renders.length;
    t.client.go('offline');
    // Re-open/render while offline (or list was open), then come back online.
    t.s.newPlayers();
    t.client.go('online');
    assert.ok(t.renders.length > rendersBefore, 'groupsRender fired on reconnect');
    assert.ok(t.asks() > asksBefore, 'greeter_new_players re-asked on reconnect');
  });
});

/* ------------------------------------------------------------------ */
/* 4. #2275 — iPad/phone Vision Quest Camera Mode + touch drag + Done */
/* ------------------------------------------------------------------ */

describe('#2275 iPad/phone Vision Quest Camera Mode delegates instead of refusing, pans by touch, and exits via Done', () => {
  it('quest-instances-feature exposes toggleRoomCamera', () => {
    assert.equal(typeof questInstancesFeature.toggleRoomCamera, 'function');
    assert.equal(typeof visionQuestRoom.toggleCamera, 'function');
  });

  it('camera-mode-feature openCameraMode and #menu-camera-btn invoke toggleRoomCamera when roomOwnsCameraKey is true', async () => {
    const prevWin = globalThis.window;
    const prevDoc = globalThis.document;
    const doc = page().doc;
    const list = doc.createElement('div');
    list.id = 'more-list';
    list.hidden = false;
    const moreBtn = doc.createElement('button');
    moreBtn.id = 'more-btn';
    moreBtn.addEventListener('click', () => { list.hidden = true; });
    doc.body.append(list, moreBtn);
    doc.getElementById = (id) => [list, moreBtn, ...list.children].find((n) => n.id === id) || null;
    globalThis.document = doc;
    const winListeners = {};
    globalThis.window = {
      addEventListener: (t, fn) => { (winListeners[t] ||= []).push(fn); },
      removeEventListener() {},
      matchMedia: () => ({ matches: true }),
      ontouchstart: null,
    };

    try {
      const { cameraModeFeature } = await import('../public/js/features/camera-mode-feature.js?fresh=2275');
      let roomCamOn = false;
      let toggles = 0;
      const toasts = [];
      const data = {};
      const engine = {
        instanceHold: 'quest-instances',
        busy: () => true,
        acting: () => false,
        street: {},
        query(name) {
          if (name === 'roomOwnsCameraKey') return true;
          if (name === 'toggleRoomCamera') {
            toggles += 1;
            roomCamOn = !roomCamOn;
            return roomCamOn;
          }
          return null;
        },
        setData: (k, v) => { data[k] = v; },
        setCameraLook() {},
        playSound() {},
        toast: (m) => toasts.push(m),
        param: () => null,
        learnedSkills: [],
        mode: 'solo',
      };

      cameraModeFeature.init(engine);
      // 1) Programmatic / Camera item entry (tryOpenCameraMode)
      const res = cameraModeFeature.openCameraMode(engine);
      assert.equal(res.ok, true);
      assert.equal(res.roomCamera, true);
      assert.equal(toggles, 1);
      assert.equal(roomCamOn, true);
      assert.deepEqual(toasts, [], 'no refusal toast');

      // 2) Touch Menu button (#menu-camera-btn)
      const btn = list.children.find((n) => n.id === 'menu-camera-btn');
      assert.ok(btn, '#menu-camera-btn created on touch device');
      btn.dispatch('click');
      await new Promise((r) => setTimeout(r, 10));
      assert.equal(toggles, 2, '#menu-camera-btn toggled room camera');
      assert.equal(roomCamOn, false);
      assert.equal(data.cameraMenuRow, 'off');
      assert.deepEqual(toasts, [], 'still no refusal toast');
    } finally {
      globalThis.window = prevWin;
      globalThis.document = prevDoc;
    }
  });

  it('vision-quest viewfinder supports touch drag-to-pan to spot the object and exits via Done button', () => {
    const prevWin = globalThis.window;
    const prevDoc = globalThis.document;
    const listeners = {};
    globalThis.window = {
      addEventListener: (t, fn) => { (listeners[t] ||= []).push(fn); },
      removeEventListener: (t, fn) => { listeners[t] = (listeners[t] || []).filter((f) => f !== fn); },
    };
    const doc = page().doc;
    let overlayEl = null;
    doc.getElementById = (id) => (id === 'qi-camera-mode' ? overlayEl : null);
    doc.body.appendChild = (node) => {
      if (node.id === 'qi-camera-mode') overlayEl = node;
      doc.body.append(node);
      return node;
    };
    globalThis.document = doc;

    try {
      const data = {};
      const sounds = [];
      let nudgedX = 0;
      const ctx = {
        run: { status: 'active' },
        data: { object: 'pumpkin', objectX: objectSpot('pumpkin').x, camera: false, look: 0, seen: false },
        engine: {
          worldW: 3000,
          camera: { x: 1800, w: 1000 },
          canvas: { getBoundingClientRect: () => ({ width: 500 }) },
          nudgeCamera(dx) { nudgedX = dx; },
        },
        PIXI: {
          Texture: { EMPTY: {} },
          AnimatedSprite: class { constructor() { this.anchor = { set() {} }; this.scale = { set() {} }; } play() {} },
        },
        kit: {
          icon: () => ({ x: 0, y: 0, scale: { set() {} } }),
          animated: () => ({ x: 0, y: 0, scale: { set() {} } }),
          sheetFrames: () => ({ frames: [{}], base: {} }),
        },
        add() {},
        register: () => ({}),
        dialogOpen: () => false,
        cardOpen: () => false,
        sound: (k) => sounds.push(k),
        setData: (k, v) => { data[k] = v; },
      };

      visionQuestRoom.enter(ctx);
      assert.equal(visionQuestRoom.toggleCamera(ctx), true);
      assert.equal(data.visionCamera, '1');
      assert.ok(overlayEl && overlayEl.hidden === false, 'viewfinder shown');

      // Drag finger right across the screen (dx = +900 CSS px at 2x world/CSS scale = -1800 world px look).
      for (const fn of listeners.pointerdown || []) fn({ pointerId: 1, clientX: 50, target: null });
      for (const fn of listeners.pointermove || []) fn({ pointerId: 1, clientX: 950, preventDefault() {} });
      for (const fn of listeners.pointerup || []) fn({ pointerId: 1 });

      assert.equal(ctx.data.look, -1800, 'panned all the way left to world x=0');
      assert.equal(nudgedX, 1800, 'camera nudged by -look');
      assert.equal(ctx.data.seen, true, 'object spotted by touch drag without keyboard');
      assert.equal(data.visionSeen, 'pumpkin');

      // Click the visible Done button to exit Camera Mode.
      const doneBtn = overlayEl.querySelector('[data-vision-camera-done]');
      assert.ok(doneBtn, 'Done button exists on viewfinder');
      doneBtn.dispatch('click');
      assert.equal(ctx.data.camera, false, 'Done button exits Camera Mode');
      assert.equal(data.visionCamera, '0');
      assert.equal(overlayEl.hidden, true);
      visionQuestRoom.clear();
    } finally {
      visionQuestRoom.clear();
      globalThis.window = prevWin;
      globalThis.document = prevDoc;
    }
  });
});

/* ------------------------------------------------------------------ */
/* 5. #2198 — Operation: Grow landscape phone clipping                */
/* ------------------------------------------------------------------ */

describe('#2198 Operation: Grow landscape phone shows whole room without fitMinShare clipping', () => {
  it('forwards fitWhole into landscapePhoneStage and omits the 0.7 fitMinShare cap', () => {
    assert.equal(LANDSCAPE_PHONE_FIT_MIN_SHARE, 0.7);
    const args = {
      width: 844,
      height: 390,
      packReserve: 132,
      sceneWidth: 2600,
      sceneHeight: 1500,
      fitViewH: 1200,
      phone: true,
    };
    const capped = stageFor({ ...args, fitWhole: false });
    const whole = stageFor({ ...args, fitWhole: true });
    const direct = landscapePhoneStage({ ...args, fitWhole: true });

    assert.equal(whole.landscape, true);
    assert.deepEqual(whole, direct);
    assert.equal(whole.viewW, 2600, `fitWhole landscape phone viewW (${whole.viewW}) shows full 2600 px width (all 4 plants)`);
    assert.ok(whole.viewH > capped.viewH + 300, `fitWhole viewH (${whole.viewH}) zooms far past capped viewH (${capped.viewH})`);
    assert.ok(whole.scale < capped.scale, `fitWhole scale (${whole.scale.toFixed(3)}) zooms out past the 0.7 cap (${capped.scale.toFixed(3)})`);
    assert.ok(capped.viewW < 2000, 'ordinary tall rooms still keep the 0.7 landscape cap when fitWhole is false');

    // Wider scene where height (not width) governs fitViewH: fitWhole reaches the exact requested fitViewH.
    const wideWhole = stageFor({ width: 844, height: 390, packReserve: 132, sceneWidth: 4000, sceneHeight: 1500, fitViewH: 1200, phone: true, fitWhole: true });
    assert.equal(wideWhole.viewH, 1200, 'fitWhole reaches full fitViewH without the 0.7 landscape cap');
  });
});

/* ------------------------------------------------------------------ */
/* 6. #2283 — Unnu Slight left-corner jump slip under dragon jaw      */
/* ------------------------------------------------------------------ */

describe('#2283 Unnu Slight (GIFUNGIBHQ1243A) seals dragon jaw cavity without blocking jumps onto the jaw', () => {
  const loadFixed = () => {
    const s = JSON.parse(readFileSync(join(ROOT, 'public/assets/streets/GIFUNGIBHQ1243A.json'), 'utf8'));
    applyStreetFixes(s);
    return s;
  };

  it('applies cavity-sealing platform and barriers idempotently alongside lineEndsAtWalls', () => {
    const s = JSON.parse(readFileSync(join(ROOT, 'public/assets/streets/GIFUNGIBHQ1243A.json'), 'utf8'));
    assert.ok(streetFixPlatforms('GIFUNGIBHQ1243A').length >= 1);
    assert.ok(streetFixBarriers('GIFUNGIBHQ1243A').length >= 2);
    const first = applyStreetFixes(s);
    assert.ok(first >= 3);
    assert.equal(s.lineEndsAtWalls, true);
    assert.equal(applyStreetFixes(s), 0, 'idempotent');
  });

  it('lets normal jumps from x=983..1083 land cleanly on the dragon jaw and walk back down-right', () => {
    const s = loadFixed();
    const plats = platformsScreen(s);
    const barriers = barriersScreen(s);
    const worldW = s.bounds.r - s.bounds.l;
    const worldH = s.bounds.b - s.bounds.t;
    const ground = (x, y, vy) => avatarGround(plats, x, y, vy, { street: s, fallback: worldH });

    for (let x0 = 983; x0 <= 1083; x0 += 5) {
      const y0 = ground(x0, 1500, 0);
      const body = { x: x0, y: y0, vx: -4.4, vy: JUMP_SPEED, onGround: false, accelPerc: 1, steerDir: -1 };
      for (let f = 0; f < 100; f += 1) {
        steerBody(body, -1, NORMAL_BUFF, 1);
        stepAvatar(body, { dt: 1, buff: NORMAL_BUFF, platforms: plats, barriers, worldW, worldH, ground });
      }
      assert.ok(body.x < 926 && body.y < 1350, `jump from x=${x0} reaches dragon jaw (ended at ${Math.round(body.x)}, ${Math.round(body.y)})`);
    }

    // Walking back down-right from the dragon jaw passes cleanly down onto the lower floor.
    const down = { x: 880, y: ground(880, 1320, 0), vx: 0, vy: 0, onGround: true, accelPerc: 0, steerDir: 1 };
    for (let f = 0; f < 100; f += 1) {
      steerBody(down, 1, NORMAL_BUFF, 1);
      stepAvatar(down, { dt: 1, buff: NORMAL_BUFF, platforms: plats, barriers, worldW, worldH, ground });
      assert.ok(down.y < 1550, `walk-down never slips to bottom (y=${down.y})`);
    }
    assert.ok(down.x > 1100 && down.y < 1530, `walk-down reaches right floor (${Math.round(down.x)}, ${Math.round(down.y)})`);
  });

  it('prevents ANY jump from x=983..1083 with vy0=-5..-11 from slipping under plat_1305279164556 to y=1600', () => {
    const s = loadFixed();
    const plats = platformsScreen(s);
    const barriers = barriersScreen(s);
    const worldW = s.bounds.r - s.bounds.l;
    const worldH = s.bounds.b - s.bounds.t;
    const ground = (x, y, vy) => avatarGround(plats, x, y, vy, { street: s, fallback: worldH });

    for (const speed of [1, 1.5]) {
      const buff = { ...NORMAL_BUFF, speed };
      for (let x0 = 983; x0 <= 1083; x0 += 2) {
        const y0 = ground(x0, 1500, 0);
        for (let vy0 = -5; vy0 >= -11; vy0 -= 0.5) {
          for (const vxInit of [-4.4 * speed, -2, 0]) {
            const body = { x: x0, y: y0, vx: vxInit, vy: vy0, onGround: false, accelPerc: vxInit ? 1 : 0, steerDir: -1 };
            for (let f = 0; f < 130; f += 1) {
              steerBody(body, -1, buff, 1);
              stepAvatar(body, { dt: 1, buff, platforms: plats, barriers, worldW, worldH, ground });
              assert.ok(
                body.y < 1550,
                `trajectory (speed=${speed}, x0=${x0}, vy0=${vy0}, vx0=${vxInit}) slipped to y=${Math.round(body.y)} at x=${Math.round(body.x)}`
              );
              if (body.onGround && f > 2) break;
            }
          }
        }
      }
    }
  });
});
