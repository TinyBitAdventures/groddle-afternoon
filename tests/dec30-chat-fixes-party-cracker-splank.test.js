/**
 * Regression tests for Dec 30 chat fixes:
 * 1. Party Hall & Staff Room ceiling colliders + wide Party Hall exit-door hitbox
 * 2. Christmas Cracker pulled alone cancel UX + empty-pack auto-stop
 * 3. Plank `Splank` pack verb in multiplayer
 */
import assert from 'node:assert/strict';
import { afterEach, beforeEach, describe, it } from 'node:test';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';

import {
  EVENT_HALL_BOUNDS,
  EVENT_HALL_CEILING_Y,
  EVENT_HALL_FLOOR_Y,
  EVENT_HALL_TSID,
  EVENT_HALL_WIDE_BOUNDS,
  EVENT_STAFF_BOUNDS,
  EVENT_STAFF_CEILING_Y,
  EVENT_STAFF_TSID,
  eventHallStreet,
  eventStaffStreet,
} from '../public/js/host-event.js?v=1ee27fb6';
import { hostEventFeature } from '../public/js/features/host-event-feature.js?v=e0c7c1b8';
import {
  avatarHeadReach,
  barriersScreen,
  headCeiling,
  isItemSolid,
  isSolidFromBelow,
  isStandable,
  platformsScreen,
} from '../public/js/street-model.js?v=baab7932';
import { CRACKER_MINE_TEXT, crackerMineLine } from '../public/js/cracker-mp.js?v=b0382468';
import { crackerMpFeature } from '../public/js/features/cracker-mp-feature.js?v=c36691b7';
import { seasonsFeature } from '../public/js/features/seasons-feature.js?v=fbdf08ad';
import { createInventory, addItem, removeItem } from '../public/js/inventory.js?v=f2b875a0';
import { PLAYER_VERBS, VERB_TEXT } from '../public/js/player-verbs-mp.js?v=679277c4';
import { playerVerbsMpFeature } from '../public/js/features/player-verbs-mp-feature.js?v=cdc0501d';
import { FakeEl, page } from './social-fake-dom.js';

const ROOT = join(import.meta.dirname, '..');

function makeFakePixi() {
  class FakeObj {
    constructor() {
      this.children = [];
      this.parent = null;
      this.listeners = {};
      this.destroyed = false;
      this.x = 0;
      this.y = 0;
      this.zIndex = 0;
      this.alpha = 1;
      this.visible = true;
      this.rotation = 0;
      this.width = 64;
      this.height = 64;
      this.eventMode = 'auto';
      this.cursor = 'auto';
      this.anchor = { set() {} };
      this.scale = {
        x: 1,
        y: 1,
        set(x, y = x) { this.x = x; this.y = y; },
      };
    }
    addChild(...kids) {
      for (const k of kids) {
        if (!k) continue;
        k.parent = this;
        this.children.push(k);
      }
      return this;
    }
    addChildAt(k, i) {
      k.parent = this;
      this.children.splice(i, 0, k);
      return k;
    }
    removeChild(k) {
      this.children = this.children.filter((c) => c !== k);
      if (k) k.parent = null;
    }
    destroy(opts = {}) {
      this.destroyed = true;
      this.scale = null;
      if (opts?.children) {
        for (const c of this.children) c.destroy?.({ children: true });
      }
      this.children = [];
    }
    on(ev, fn) {
      (this.listeners[ev] ||= []).push(fn);
    }
    emit(ev, payload) {
      for (const fn of this.listeners[ev] || []) fn(payload);
    }
    rect() { return this; }
    roundRect() { return this; }
    circle() { return this; }
    ellipse() { return this; }
    fill() { return this; }
    stroke() { return this; }
    clear() { return this; }
  }
  class FakeTexture {
    constructor(opts = {}) {
      Object.assign(this, opts);
      this.source = opts.source || null;
      this.width = 64;
      this.height = 64;
    }
    on() {}
  }
  FakeTexture.EMPTY = new FakeTexture();
  FakeTexture.from = () => new FakeTexture();
  class FakeImageSource {
    constructor(opts = {}) { Object.assign(this, opts); this.width = 64; this.height = 64; }
    update() {}
  }
  return {
    Container: FakeObj,
    Graphics: FakeObj,
    Sprite: FakeObj,
    Text: FakeObj,
    Texture: FakeTexture,
    ImageSource: FakeImageSource,
    Rectangle: class Rectangle {
      constructor(x, y, w, h) { Object.assign(this, { x, y, w, h }); }
    },
  };
}

function makeDomEnv() {
  const t = page();
  const origCreate = t.doc.createElement.bind(t.doc);
  const wrapEl = (n) => {
    n.appendChild = (c) => { n.append(c); return c; };
    n.focus = () => {};
    if (String(n.tagName || '').toLowerCase() === 'canvas') {
      n.getContext = () => ({
        clearRect() {},
        fillRect() {},
        drawImage() {},
        getImageData: () => ({ data: new Uint8ClampedArray(4), width: 1, height: 1 }),
      });
    }
    const origDesc = Object.getOwnPropertyDescriptor(FakeEl.prototype, 'innerHTML');
    Object.defineProperty(n, 'innerHTML', {
      configurable: true,
      get: () => (origDesc?.get ? origDesc.get.call(n) : n._html || ''),
      set: (v) => {
        if (origDesc?.set) origDesc.set.call(n, v);
        else n._html = v;
        if (String(v).includes('verb-menu-title')) {
          const title = wrapEl(origCreate('div'));
          title.className = 'verb-menu-title';
          const close = wrapEl(origCreate('button'));
          close.className = 'verb-menu-x';
          const body = wrapEl(origCreate('div'));
          body.className = 'pverb-body';
          n.append(title, close, body);
        }
      },
    });
    return n;
  };
  t.doc.createElement = (tag) => wrapEl(origCreate(tag));
  t.doc.head.appendChild = (c) => { t.doc.head.append(c); return c; };
  t.doc.body.appendChild = (c) => { t.doc.body.append(c); return c; };
  const root = t.doc.getElementById('game-root');
  if (root) root.appendChild = (c) => { root.append(c); return c; };
  t.doc.documentElement = new FakeEl('html');
  t.doc.baseURI = 'https://groddleafternoon.com/play/online/';
  return t;
}

describe('Fix 1: Party Hall & Staff Room ceiling colliders and wide exit-door hitbox', () => {
  const saved = {};
  beforeEach(() => {
    for (const k of ['document', 'window', 'PIXI']) saved[k] = globalThis[k];
    const t = makeDomEnv();
    globalThis.document = t.doc;
    globalThis.window = { innerWidth: 1280, innerHeight: 800, addEventListener() {}, removeEventListener() {} };
    globalThis.PIXI = makeFakePixi();
    hostEventFeature._reset();
  });
  afterEach(() => {
    hostEventFeature._reset();
    for (const [k, v] of Object.entries(saved)) {
      if (v === undefined) delete globalThis[k];
      else globalThis[k] = v;
    }
  });

  it('adds pc_perm: 1 ceiling colliders matching visual ceilings in usual/wide Party Hall and Staff Room, and matches shipped JSONs', () => {
    assert.equal(EVENT_HALL_CEILING_Y, -545);
    assert.equal(EVENT_STAFF_CEILING_Y, -798);

    const hallUsual = eventHallStreet();
    const hallWide = eventHallStreet({ wide: true });
    const staff = eventStaffStreet();

    for (const [name, street, bounds, ceilId, ceilY] of [
      ['Party Hall (usual)', hallUsual, EVENT_HALL_BOUNDS, 'ev_hall_ceiling', -545],
      ['Party Hall (wide)', hallWide, EVENT_HALL_WIDE_BOUNDS, 'ev_hall_ceiling', -545],
      ['Staff Room', staff, EVENT_STAFF_BOUNDS, 'ev_staff_ceiling', -798],
    ]) {
      const ceil = street.platforms.find((p) => p.id === ceilId);
      assert.ok(ceil, `${name} has ${ceilId}`);
      assert.equal(ceil.x1, bounds.l, `${name} ceiling spans left bound`);
      assert.equal(ceil.x2, bounds.r, `${name} ceiling spans right bound`);
      assert.equal(ceil.y1, ceilY, `${name} ceiling y1`);
      assert.equal(ceil.y2, ceilY, `${name} ceiling y2`);
      assert.equal(ceil.pc_perm, 1, `${name} ceiling pc_perm: 1`);
      assert.equal(isSolidFromBelow(ceil), true);
      assert.equal(isStandable(ceil), false);
      assert.equal(isItemSolid(ceil), false);
      assert.equal(street.stats.platformCount, street.platforms.length);

      // Physics check: rising avatar head cannot cross above the ceiling anywhere inside the walls.
      const plats = platformsScreen(street);
      const walls = barriersScreen(street);
      const head = avatarHeadReach(1);
      const ceilSY = ceilY - bounds.t;
      const wallLeftSX = walls[0].x;
      const wallRightSX = walls[1].x;
      for (const testX of [wallLeftSX + 2, (wallLeftSX + wallRightSX) / 2, wallRightSX - 2]) {
        const clamped = headCeiling(plats, testX, ceilSY + head.reach + 30, testX, ceilSY + head.reach - 40, head, 2, walls);
        assert.equal(clamped, ceilSY + head.reach, `${name} stops rising head at x=${testX}`);
      }
    }

    const hallFile = JSON.parse(readFileSync(join(ROOT, `public/assets/streets/${EVENT_HALL_TSID}.json`), 'utf8'));
    const staffFile = JSON.parse(readFileSync(join(ROOT, `public/assets/streets/${EVENT_STAFF_TSID}.json`), 'utf8'));
    assert.deepEqual(JSON.parse(JSON.stringify(hallUsual)), hallFile);
    assert.deepEqual(JSON.parse(JSON.stringify(staff)), staffFile);
  });

  it('aligns Exit Door hitbox and Party ATM with the visual door in usual Party Hall, wide Party Hall, and Staff Room', () => {
    const PIXI = globalThis.PIXI;
    for (const { label, venue, wide, street, tsid } of [
      { label: 'Party Hall (usual)', venue: 'party_hall', wide: false, street: eventHallStreet(), tsid: EVENT_HALL_TSID },
      { label: 'Party Hall (wide)', venue: 'party_hall', wide: true, street: eventHallStreet({ wide: true }), tsid: EVENT_HALL_TSID },
      { label: 'Staff Room', venue: 'staff_room', wide: false, street: eventStaffStreet(), tsid: EVENT_STAFF_TSID },
    ]) {
      const registered = [];
      const engine = {
        mode: 'solo',
        started: true,
        PIXI,
        entityLayer: new PIXI.Container(),
        fxLayer: new PIXI.Container(),
        streetTsid: tsid,
        street,
        platforms: platformsScreen(street),
        player: { id: 1, name: 'Host', x: 500, y: EVENT_HALL_FLOOR_Y - street.bounds.t },
        pc: { currants: 1000, energy: 100, mood: 100 },
        inv: {},
        param: () => null,
        setData() {},
        save() {},
        updateHud() {},
        pushActivity() {},
        toast() {},
        register(t) { registered.push(t); return t; },
        unregister(t) {
          const i = registered.indexOf(t);
          if (i >= 0) registered.splice(i, 1);
        },
        query: () => null,
      };
      hostEventFeature._reset();
      hostEventFeature._setActive({
        id: 1,
        code: 'TEST1',
        street: 'PARTY_EV_TEST',
        hostId: 1,
        hostName: 'Host',
        title: 'Test Event',
        style: venue === 'staff_room' ? 'birthday' : 'garden',
        venue,
        minGuests: 1,
        phase: 'running',
        guests: [{ id: 1, name: 'Host', host: true }],
        coming: [],
        decor: wide ? { size: 'wide', pieces: [] } : { pieces: [] },
        startedAt: Date.now(),
        endsAt: Date.now() + 60_000,
        solo: true,
      });
      hostEventFeature.onStreetEnter(street, engine);

      const visualDoor = street.layers[0].decos.find((d) => d.id === 'ev_hall_door' || d.id === 'ev_staff_door');
      const expectedDoorSX = visualDoor.x; // the layer's own px, as it is drawn
      const doorTarget = registered.find((t) => t.classId === 'host_event_door');
      const atmTarget = registered.find((t) => t.classId === 'host_event_atm');
      assert.ok(doorTarget, `${label} registers exit door target`);
      assert.equal(doorTarget.sprite.x, expectedDoorSX, `${label} door hitbox matches visual door at screen x=${expectedDoorSX}`);
      assert.equal(doorTarget.sprite.x, 160, `${label} door hitbox is at screen x=160`);
      assert.ok(atmTarget, `${label} registers Party ATM target`);
      assert.equal(atmTarget.sprite.x, expectedDoorSX + 128, `${label} ATM sits 128 px beside exit door`);
    }
  });
});

describe('Fix 2: Christmas Cracker pulled alone cancel UX + empty-pack auto-stop', () => {
  function makeCrackerEnv({ mode = 'multiplayer', players = [] } = {}) {
    const PIXI = makeFakePixi();
    const sent = [];
    const toasts = [];
    const activity = [];
    const data = {};
    const handlers = new Map();
    const client = {
      state: 'online',
      street: 'GXMAS',
      me: { id: 1, name: 'Ada' },
      players,
      send(kind, payload) { sent.push({ kind, ...payload }); return true; },
      on(type, fn) { handlers.set(type, fn); return () => handlers.delete(type); },
      owed() { return () => {}; },
    };
    const features = [seasonsFeature, crackerMpFeature];
    const engine = {
      mode,
      PIXI,
      fxLayer: new PIXI.Container(),
      entityLayer: new PIXI.Container(),
      inv: createInventory(),
      started: true,
      player: { x: 200, y: 400 },
      param: () => null,
      setData(k, v) { data[k] = v; },
      playSound() {},
      pushActivity(line) { activity.push(line); },
      toast(line) { toasts.push(line); },
      refreshPack() {},
      save() {},
      query(hook, ...args) {
        if (hook === 'realtimeClient') return client;
        for (const f of features) {
          if (typeof f[hook] !== 'function') continue;
          const out = f[hook](...args);
          if (out != null) return out;
        }
        return null;
      },
    };
    seasonsFeature._reset();
    seasonsFeature.restore({}, null);
    crackerMpFeature.onStreetClear();
    crackerMpFeature.onTick(16, 0, engine);
    return { engine, client, sent, toasts, activity, data, handlers };
  }

  it('marks stop_waiting as primary with a clear tooltip and auto-stops when the last cracker leaves the pack', () => {
    const env = makeCrackerEnv({ mode: 'multiplayer', players: [{ id: 2, name: 'Bo' }] });
    addItem(env.engine.inv, 'glitchmas_cracker', 1);

    seasonsFeature.runPackVerb('glitchmas_cracker', 'pull', env.engine);
    assert.equal(env.data.crackerArt, 'waiting');
    assert.equal(seasonsFeature.crackerOnlineWaiting(), true);

    const verbs = seasonsFeature.packVerbs('glitchmas_cracker', env.engine);
    const stopVerb = verbs.find((v) => v.id === 'stop_waiting');
    assert.ok(stopVerb, 'stop_waiting verb shown while waiting');
    assert.equal(stopVerb.primary, true);
    assert.equal(stopVerb.enabled, true);
    assert.ok(stopVerb.tooltip.length > 0, 'stop_waiting has a clear tooltip');
    assert.doesNotMatch(stopVerb.tooltip, /[—–]/);

    // Selling/storing/mailing the last cracker while waiting auto-cancels on tick.
    removeItem(env.engine.inv, 'glitchmas_cracker', 1);
    seasonsFeature.onTick(16, Date.now() + 50, env.engine);
    assert.equal(env.data.crackerArt, 'none');
    assert.equal(seasonsFeature.crackerOnlineWaiting(), null);
    assert.deepEqual(env.sent.map((s) => s.kind), ['cracker_pull', 'cracker_stop']);

    // Solo waiting also auto-stops if the last cracker disappears before a helper grabs it.
    const solo = makeCrackerEnv({ mode: 'solo' });
    addItem(solo.engine.inv, 'glitchmas_cracker', 1);
    seasonsFeature.runPackVerb('glitchmas_cracker', 'pull', solo.engine);
    assert.equal(solo.data.crackerArt, 'waiting');
    removeItem(solo.engine.inv, 'glitchmas_cracker', 1);
    seasonsFeature.onTick(16, Date.now() + 50, solo.engine);
    assert.equal(solo.data.crackerArt, 'none');
    assert.equal(seasonsFeature.packVerbs('glitchmas_cracker', solo.engine)[0].id, 'pull');
  });

  it('cancels waiting directly when clicking your own floating cracker or banner while alone, and explains how to cancel when others are present', () => {
    for (const t of [CRACKER_MINE_TEXT, crackerMineLine(0), crackerMineLine(2)]) {
      assert.doesNotMatch(t, /[—–]/);
    }
    assert.match(crackerMineLine(2), /Stop waiting/);
    assert.match(crackerMineLine(2), /walk off the street/);

    // Alone: clicking the floating banner ("Another player has to pull this.") cancels waiting directly.
    const alone = makeCrackerEnv({ mode: 'multiplayer', players: [{ id: 1, name: 'Ada' }] });
    addItem(alone.engine.inv, 'glitchmas_cracker', 1);
    seasonsFeature.runPackVerb('glitchmas_cracker', 'pull', alone.engine);
    assert.equal(seasonsFeature.crackerOnlineWaiting(), true);

    const mineHit = alone.engine.fxLayer.children.find((c) => c.label === 'cracker:mine');
    const mineTip = alone.engine.fxLayer.children[alone.engine.fxLayer.children.indexOf(mineHit) + 1];
    assert.ok(mineHit && mineTip, 'floating cracker hit area and banner exist');
    assert.equal(mineTip.eventMode, 'static', 'banner itself is clickable');

    mineTip.emit('pointerdown', {});
    assert.equal(seasonsFeature.crackerOnlineWaiting(), null, 'waiting cancelled on banner click when alone');
    assert.equal(alone.data.crackerArt, 'none');
    assert.deepEqual(alone.sent.map((s) => s.kind), ['cracker_pull', 'cracker_stop']);
    assert.match(alone.toasts.at(-1), /Nobody else is on this street/);
    assert.equal(mineTip.destroyed, true, 'floating banner removed immediately');

    // With another player on the street: clicking does not cancel, and toasts how to cancel.
    const withFriend = makeCrackerEnv({
      mode: 'multiplayer',
      players: [{ id: 1, name: 'Ada' }, { id: 2, name: 'Bo' }],
    });
    addItem(withFriend.engine.inv, 'glitchmas_cracker', 1);
    seasonsFeature.runPackVerb('glitchmas_cracker', 'pull', withFriend.engine);
    const friendHit = withFriend.engine.fxLayer.children.find((c) => c.label === 'cracker:mine');
    friendHit.emit('pointerdown', {});
    assert.equal(seasonsFeature.crackerOnlineWaiting(), true, 'keeps waiting when another player is on the street');
    assert.deepEqual(withFriend.sent.map((s) => s.kind), ['cracker_pull']);
    assert.match(withFriend.toasts.at(-1), /Somebody else here has to click it/);
    assert.match(withFriend.toasts.at(-1), /Stop waiting/);
  });
});

describe('Fix 3: Plank Splank pack verb in multiplayer', () => {
  const saved = {};
  beforeEach(() => {
    for (const k of ['document', 'requestAnimationFrame']) saved[k] = globalThis[k];
    const t = makeDomEnv();
    globalThis.document = t.doc;
    globalThis.requestAnimationFrame = (fn) => fn();
  });
  afterEach(() => {
    for (const [k, v] of Object.entries(saved)) {
      if (v === undefined) delete globalThis[k];
      else globalThis[k] = v;
    }
  });

  function makeMpEngine() {
    const sent = [];
    const toasts = [];
    const client = {
      me: { id: 1, name: 'Ada' },
      state: 'online',
      players: [{ id: 2, name: 'Bo', x: 10, y: 0 }],
      sent,
      on() { return () => {}; },
      send(kind, payload) { sent.push([kind, payload]); return true; },
    };
    const engine = {
      mode: 'multiplayer',
      started: true,
      streetTsid: 'GA5A',
      instanceHold: null,
      player: { x: 0, y: 0 },
      pc: { energy: 100, mood: 50, maxEnergy: 100, maxMood: 100 },
      inv: { plank: 2 },
      toasts,
      query(hook) { return hook === 'realtimeClient' ? client : null; },
      pushActivity() {},
      toast(msg) { toasts.push(String(msg)); },
      setData() {},
      activeBuffIds: () => [],
      emotionalBearUpgrades: () => [],
      updateHud() {},
      refreshPack() {},
      save() {},
    };
    playerVerbsMpFeature.init(engine);
    playerVerbsMpFeature.restore(null, engine);
    playerVerbsMpFeature.onTick(16, Date.now(), engine);
    return { engine, client, sent, toasts };
  }

  it('offers Splank on plank in multiplayer, opens player picker, and sends verb_do splank', () => {
    const { engine, client, sent, toasts } = makeMpEngine();
    const rows = playerVerbsMpFeature.packVerbs('plank', engine);
    assert.deepEqual(rows, [{
      id: 'pverb_splank',
      label: 'Splank',
      enabled: true,
      reason: '',
      tooltip: PLAYER_VERBS.splank.tooltip,
    }]);

    // Running pack verb opens the player picker modal ("Splank whom?").
    assert.equal(playerVerbsMpFeature.runPackVerb('plank', 'pverb_splank', engine), true);
    const modal = globalThis.document.getElementById('pverb-modal');
    assert.ok(modal, 'player picker modal opened');
    const btn = modal.querySelector('[data-pverb-to="2"]');
    assert.ok(btn, 'lists other player on the street');
    btn.click();
    assert.equal(sent.at(-1)[0], 'verb_do');
    assert.equal(sent.at(-1)[1].verb, 'splank');
    assert.equal(sent.at(-1)[1].to, 2);

    // Alone on the street: disabled with VERB_TEXT.nobody, and runPackVerb toasts instead of opening picker.
    client.players = [];
    const aloneRows = playerVerbsMpFeature.packVerbs('plank', engine);
    assert.equal(aloneRows[0].enabled, false);
    assert.equal(aloneRows[0].reason, VERB_TEXT.nobody);
    assert.equal(playerVerbsMpFeature.runPackVerb('plank', 'pverb_splank', engine), true);
    assert.equal(toasts.at(-1), VERB_TEXT.nobody);
    assert.equal(globalThis.document.getElementById('pverb-modal'), null);
    client.players = [{ id: 2, name: 'Bo', x: 10, y: 0 }];

    // Disabled in race, Game of Crowns, and Math Mayhem rooms.
    for (const room of [
      { streetTsid: 'RACE_SPACE_RACE', instanceHold: null },
      { streetTsid: 'CROWNS_1', instanceHold: null },
      { streetTsid: 'GHFFV931FRF3TMS', instanceHold: 'it_game' },
      { streetTsid: 'MAYHEM_0011223344556677', instanceHold: 'math_mayhem' },
      { streetTsid: 'GA5A', instanceHold: 'math_mayhem' },
    ]) {
      engine.streetTsid = room.streetTsid;
      engine.instanceHold = room.instanceHold;
      const r = playerVerbsMpFeature.packVerbs('plank', engine);
      assert.equal(r[0].enabled, false, `disabled in ${room.streetTsid}/${room.instanceHold}`);
      assert.equal(r[0].reason, VERB_TEXT.plankRace);
      toasts.length = 0;
      assert.equal(playerVerbsMpFeature.runPackVerb('plank', 'pverb_splank', engine), true);
      assert.equal(toasts.at(-1), VERB_TEXT.plankRace);
    }

    // Solo mode returns null.
    assert.equal(playerVerbsMpFeature.packVerbs('plank', { ...engine, mode: 'solo' }), null);
  });
});
