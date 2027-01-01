/**
 * Regression tests for Party Hall fixes (#2114, #2115, #2118):
 *   1. fitEventSprite null-scale crash when a room clears before async textures finish decoding
 *   2. Party Hall game machines:
 *      - Race Ticket Dispenser opens the Race Ticket store and lets tickets activate while running
 *      - Crown Game Teleporter offers Play Game of Crowns and Play Math Mayhem (online & offline UX)
 *      - Returning to an ended event street redirects back to returnTo / fallback instead of stranding
 *   3. Standable Party Hall Show Stage:
 *      - drawRoomDecor syncs scaled FURNITURE_PLATS "591" one-way platforms into engine.platforms
 *      - clearRoomViews removes all ev_decor_plat_* lines without touching the hall floor
 */
import assert from 'node:assert/strict';
import { afterEach, beforeEach, describe, it } from 'node:test';

import { createFeatureHost } from '../public/js/feature-host.js?v=b970334f';
import { hostEventFeature, enterEventRoom } from '../public/js/features/host-event-feature.js?v=8732f334';
import { racesFeature } from '../public/js/features/races-feature.js?v=65a4525c';
import { gameTeleporterFeature, GAME_TELEPORTER_TEXT } from '../public/js/features/game-teleporter-feature.js?v=fd122d4c';
import { mayhemFeature } from '../public/js/features/mayhem-feature.js?v=018a0ffb';
import { MAYHEM_TEXT } from '../public/js/math-mayhem.js?v=c2e47788';
import { EVENT_HALL_BOUNDS, EVENT_HALL_FLOOR_Y, EVENT_HALL_TSID } from '../public/js/host-event.js?v=7ed84861';
import { INTERROGATION_FALLBACK } from '../public/js/interrogation-room.js?v=f621c3b9';
import { isItemSolid, isSolidFromBelow, isStandable, resolveGround } from '../public/js/street-model.js?v=df7f514c';
import { FakeEl, page } from './social-fake-dom.js';

function makeFakePixi({ startUnloaded = false } = {}) {
  const createdSprites = [];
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
      this.width = 0;
      this.height = 0;
      this.anchor = { set() {} };
      this.scale = {
        x: 1,
        y: 1,
        set(x, y = x) {
          this.x = x;
          this.y = y;
        },
      };
    }
    addChild(...kids) {
      for (const k of kids) {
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
      k.parent = null;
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
    rect() { return this; }
    roundRect() { return this; }
    circle() { return this; }
    ellipse() { return this; }
    fill() { return this; }
    stroke() { return this; }
    clear() { return this; }
  }
  class FakeSprite extends FakeObj {
    constructor(tex) {
      super();
      this.texture = tex;
      createdSprites.push(this);
    }
  }
  class FakeTexture {
    constructor(opts = {}) {
      Object.assign(this, opts);
      this.source = opts.source || null;
      this.width = startUnloaded ? 1 : 64;
      this.height = startUnloaded ? 1 : 64;
    }
    on() {}
  }
  FakeTexture.EMPTY = new FakeTexture();
  FakeTexture.from = () => new FakeTexture();
  class FakeImageSource {
    constructor(opts = {}) {
      Object.assign(this, opts);
      this.resource = opts.resource || null;
      this.width = startUnloaded ? 1 : 64;
      this.height = startUnloaded ? 1 : 64;
    }
    update() {}
  }
  return {
    PIXI: {
      Container: FakeObj,
      Graphics: FakeObj,
      Sprite: FakeSprite,
      Text: FakeObj,
      Texture: FakeTexture,
      ImageSource: FakeImageSource,
      Rectangle: class Rectangle {
        constructor(x, y, w, h) { Object.assign(this, { x, y, w, h }); }
      },
    },
    createdSprites,
  };
}

function makeDomEnv() {
  const t = page();
  const origCreate = t.doc.createElement.bind(t.doc);
  const attachHelpers = (n) => {
    n.appendChild = (c) => { n.append(c); return c; };
    const origQs = n.querySelector?.bind(n);
    const origQsa = n.querySelectorAll?.bind(n);
    const stubMap = new Map();
    n.querySelector = (sel) => {
      const hit = origQs?.(sel);
      if (hit) return hit;
      if (String(sel).includes('data-race-')) {
        if (!stubMap.has(sel)) stubMap.set(sel, attachHelpers(origCreate('div')));
        return stubMap.get(sel);
      }
      return null;
    };
    n.querySelectorAll = (sel) => {
      const hits = origQsa?.(sel) || [];
      if (hits.length) return hits;
      if (String(sel).includes('data-race-')) return [n.querySelector(sel)];
      return [];
    };
    return n;
  };
  t.doc.createElement = (tag) => {
    const n = attachHelpers(origCreate(tag));
    if (String(tag).toLowerCase() === 'canvas') {
      n.getContext = () => ({
        clearRect() {},
        fillRect() {},
        drawImage() {},
        getImageData: () => ({ data: new Uint8ClampedArray(4), width: 1, height: 1 }),
      });
    }
    return n;
  };
  t.doc.head.appendChild = (c) => { t.doc.head.append(c); return c; };
  t.doc.body.appendChild = (c) => { t.doc.body.append(c); return c; };
  const root = t.doc.getElementById('game-root');
  if (root) root.appendChild = (c) => { root.append(c); return c; };
  t.doc.documentElement = new FakeEl('html');
  t.doc.baseURI = 'https://groddleafternoon.com/play/online/';
  return t;
}

function makeRtClient(street = 'PARTY_EV_AABBCCDDEEFF') {
  const listeners = new Map();
  const sent = [];
  return {
    state: 'online',
    street,
    me: { id: 10, name: 'HostGlitch' },
    players: [{ id: 11, name: 'GuestGlitch' }],
    sent,
    on(ev, fn) {
      if (!listeners.has(ev)) listeners.set(ev, []);
      listeners.get(ev).push(fn);
      return () => { listeners.set(ev, (listeners.get(ev) || []).filter((f) => f !== fn)); };
    },
    send(kind, payload) {
      sent.push([kind, payload]);
      return true;
    },
  };
}

function makeHallEngine({ mode = 'multiplayer', rt = null, PIXI = null } = {}) {
  const pixi = PIXI || makeFakePixi().PIXI;
  const host = createFeatureHost([hostEventFeature, racesFeature, gameTeleporterFeature, mayhemFeature]);
  const floorY = EVENT_HALL_FLOOR_Y - EVENT_HALL_BOUNDS.t;
  const registered = [];
  const toasts = [];
  const dialogues = [];
  const trips = [];
  const data = {};

  const engine = {
    mode,
    started: true,
    PIXI: pixi,
    entityLayer: new pixi.Container(),
    fxLayer: new pixi.Container(),
    instanceHold: null,
    streetTsid: EVENT_HALL_TSID,
    street: { tsid: EVENT_HALL_TSID, label: 'Party Hall', bounds: { ...EVENT_HALL_BOUNDS } },
    platforms: [{ id: 'ev_hall_floor', x1: 50, y1: floorY, x2: 1750, y2: floorY, pcPerm: -1, pc_perm: -1, itemPerm: -1, item_perm: -1 }],
    player: { id: 10, name: 'HostGlitch', x: 900, y: floorY },
    pc: { currants: 500, energy: 80, mood: 80, imaginationUpgrades: [] },
    inv: { race_ticket_space_race: 1 },
    realtime: rt,
    registered,
    toasts,
    dialogues,
    trips,
    data,
    homeContext: () => ({ inHome: false, owned: false }),
    inScene: () => false,
    transientInstance() { return Boolean(this.instanceHold); },
    param: () => null,
    setData(k, v) { data[k] = v; },
    wayBackLine: () => '',
    save() {},
    updateHud() {},
    pushActivity() {},
    playSound() {},
    toast(msg) { toasts.push(String(msg)); },
    scriptedDialogue(cfg) { dialogues.push(cfg); },
    register(t) { registered.push(t); return t; },
    unregister(t) {
      const i = registered.indexOf(t);
      if (i >= 0) registered.splice(i, 1);
    },
    travelGate(tsid, meta) { return host.travelGate(tsid, engine, meta); },
    query(hook, ...args) {
      if (hook === 'realtimeClient') return rt;
      return host.query(hook, ...args);
    },
    async enter(tsid, opts = {}) {
      trips.push({ tsid, opts });
      engine.streetTsid = tsid;
      engine.street = { tsid, label: tsid };
      return true;
    },
  };
  return { engine, host };
}

function runningPartyHallEvent({ solo = false, pieces = null } = {}) {
  return {
    id: 77,
    code: 'HALL77',
    street: 'PARTY_EV_AABBCCDDEEFF',
    hostId: 10,
    hostName: 'HostGlitch',
    title: 'Game Night',
    style: 'disco',
    venue: 'party_hall',
    minGuests: 2,
    phase: 'running',
    guests: [{ id: 10, name: 'HostGlitch', host: true }, { id: 11, name: 'GuestGlitch' }],
    coming: [],
    decor: {
      swatches: { wall: 'black_dots', floor: 'dark_dance', ceiling: 'night_sky' },
      pieces: pieces || [
        { slot: 'table', piece: 'show_stage', x: 0 },
        { slot: 'game', piece: 'race_dispenser', x: -240 },
        { slot: 'game', piece: 'crown_teleporter', x: 240 },
      ],
    },
    startedAt: Date.now() - 5000,
    endsAt: Date.now() + 600_000,
    solo,
  };
}

describe('Party Hall Fixes (#2114, #2115, #2118)', () => {
  const saved = {};
  beforeEach(() => {
    for (const k of ['document', 'window', 'PIXI', 'Image']) saved[k] = globalThis[k];
    const t = makeDomEnv();
    globalThis.document = t.doc;
    globalThis.window = { innerWidth: 1280, innerHeight: 800, addEventListener() {}, removeEventListener() {} };
    globalThis.PIXI = makeFakePixi().PIXI;
    hostEventFeature._reset();
  });
  afterEach(() => {
    hostEventFeature._reset();
    for (const [k, v] of Object.entries(saved)) {
      if (v === undefined) delete globalThis[k];
      else globalThis[k] = v;
    }
  });

  it('#2114/#2118: fitEventSprite skips destroyed/null-scale sprites when async textures load after room clear', async () => {
    const pendingImages = [];
    globalThis.Image = class PendingImage {
      constructor() {
        this.width = 235;
        this.height = 81;
        this.naturalWidth = 235;
        this.naturalHeight = 81;
        this.onload = null;
        this.onerror = null;
        pendingImages.push(this);
      }
      set src(v) { this._src = v; }
      get src() { return this._src; }
    };
    const { PIXI, createdSprites } = makeFakePixi({ startUnloaded: true });
    globalThis.PIXI = PIXI;
    const { engine } = makeHallEngine({ mode: 'solo', PIXI });
    const uniqueArt = `assets/sprites/test_pending_${Date.now()}.webp`;

    hostEventFeature._setActive(runningPartyHallEvent({
      solo: true,
      pieces: [{ slot: 'table', piece: 'show_stage', x: 0 }],
    }));
    hostEventFeature.onStreetEnter(engine.street, engine);
    assert.ok(createdSprites.length > 0, 'decor sprites were created');

    // Clear the room BEFORE any async image finishes loading (destroys sprites & nulls scale).
    hostEventFeature.onStreetClear(engine);
    assert.ok(createdSprites.every((sp) => sp.destroyed && sp.scale === null));

    // Resolve all pending image decodes; must not throw TypeError on null scale.
    assert.ok(pendingImages.length > 0, 'at least one async image decode was queued');
    for (const img of pendingImages) img.onload?.();
    await new Promise((r) => setTimeout(r, 20));
    assert.ok(uniqueArt.length > 0);
  });

  it('#2114: Race Ticket Dispenser opens race store and allows ticket activation while running', () => {
    const rt = makeRtClient();
    const { engine } = makeHallEngine({ mode: 'multiplayer', rt });
    racesFeature.init(engine);

    // During prep: verb disabled, hostEventRaceHere null, travelGate blocks race.
    const ev = runningPartyHallEvent({ solo: false });
    ev.phase = 'prep';
    hostEventFeature._setActive(ev);
    engine.instanceHold = 'host_event';
    assert.equal(hostEventFeature.hostEventRaceHere(engine), null);
    assert.equal(hostEventFeature.travelGate('RACE_SPACE_RACE', engine, { via: 'race' })?.ok, false);
    const raceTarget = { classId: 'host_event_game', state: { game: 'race' } };
    const prepVerbs = hostEventFeature.verbsFor(raceTarget, engine);
    assert.equal(prepVerbs[0].label, 'Buy Race Tickets');
    assert.equal(prepVerbs[0].enabled, false);

    // Running: verb enabled, clicking opens the Race Ticket Dispenser store.
    hostEventFeature._setActive(runningPartyHallEvent({ solo: false }));
    hostEventFeature.onStreetEnter(engine.street, engine);
    const runVerbs = hostEventFeature.verbsFor(raceTarget, engine);
    assert.equal(runVerbs.length, 1);
    assert.equal(runVerbs[0].id, 'play');
    assert.equal(runVerbs[0].label, 'Buy Race Tickets');
    assert.equal(runVerbs[0].enabled, true);

    assert.equal(hostEventFeature.runVerb(raceTarget, 'play', engine), true);
    assert.equal(engine.data.raceStore, 'open');

    // Race ticket activation is unblocked in a running Party Hall, while non-race map routes stay blocked.
    assert.equal(hostEventFeature.hostEventRaceHere(engine), true);
    assert.equal(hostEventFeature.travelGate('RACE_SPACE_RACE', engine, { via: 'race' }), null);
    assert.equal(hostEventFeature.travelGate('GLI2V0UN7RD1T2J', engine, {})?.ok, false);
    const packVerbs = racesFeature.packVerbs('race_ticket_space_race', engine);
    assert.equal(packVerbs[0].enabled, true, `expected race ticket enabled, got reason: ${packVerbs[0].reason}`);
  });

  it('#2115: Crown Game Teleporter offers Game of Crowns & Math Mayhem (online & offline)', () => {
    const rt = makeRtClient();
    const { engine } = makeHallEngine({ mode: 'multiplayer', rt });
    hostEventFeature._setActive(runningPartyHallEvent({ solo: false }));
    hostEventFeature.onStreetEnter(engine.street, engine);

    const teleTarget = { classId: 'host_event_game', state: { game: 'crowns' } };
    const verbs = hostEventFeature.verbsFor(teleTarget, engine);
    assert.deepEqual(verbs.map((v) => [v.id, v.label, v.enabled]), [
      ['play_crowns', 'Play Game of Crowns', true],
      ['play_mayhem', 'Play Math Mayhem', true],
    ]);

    // Play Game of Crowns activates game-teleporter-feature's scripted dialogue.
    assert.equal(hostEventFeature.runVerb(teleTarget, 'play_crowns', engine), true);
    assert.equal(engine.dialogues.length, 1);
    assert.equal(engine.dialogues[0].title, GAME_TELEPORTER_TEXT.label);
    assert.equal(engine.dialogues[0].beats[0].text, GAME_TELEPORTER_TEXT.question);

    // Play Math Mayhem sends mayhem_join online.
    assert.equal(hostEventFeature.runVerb(teleTarget, 'play_mayhem', engine), true);
    assert.deepEqual(rt.sent.at(-1), ['mayhem_join', {}]);

    // Offline/solo: Crowns enabled, Mayhem disabled with clear reason and toasts if invoked directly.
    const soloEnv = makeHallEngine({ mode: 'solo' });
    hostEventFeature._setActive(runningPartyHallEvent({ solo: true }));
    hostEventFeature.onStreetEnter(soloEnv.engine.street, soloEnv.engine);
    const soloVerbs = hostEventFeature.verbsFor(teleTarget, soloEnv.engine);
    assert.equal(soloVerbs[0].id, 'play_crowns');
    assert.equal(soloVerbs[0].enabled, true);
    assert.equal(soloVerbs[1].id, 'play_mayhem');
    assert.equal(soloVerbs[1].enabled, false);
    assert.equal(soloVerbs[1].reason, MAYHEM_TEXT.solo);
    hostEventFeature.runVerb(teleTarget, 'play_mayhem', soloEnv.engine);
    assert.ok(soloEnv.engine.toasts.includes(MAYHEM_TEXT.solo));
  });

  it('#2114/#2115: returning to an ended event street redirects back to returnTo or fallback', async () => {
    const { engine } = makeHallEngine({ mode: 'solo' });
    engine.streetTsid = 'GIFTESTERSLAB01';
    engine.player = { id: 10, name: 'HostGlitch', x: 320, y: 978 };

    // Enter a running Party Hall from The Testers' Lab so returnTo is recorded.
    await enterEventRoom(engine, runningPartyHallEvent({ solo: true }));
    assert.equal(engine.streetTsid, EVENT_HALL_TSID);
    engine.trips.length = 0;

    // Event ends while player is away in a game; player returns to the empty hall.
    hostEventFeature._setActive(null);
    hostEventFeature.onStreetEnter({ tsid: EVENT_HALL_TSID }, engine);
    await new Promise((r) => setTimeout(r, 380));
    assert.equal(engine.trips.length, 1);
    assert.equal(engine.trips[0].tsid, 'GIFTESTERSLAB01');

    // Without returnTo, falls back to INTERROGATION_FALLBACK.
    hostEventFeature._reset();
    engine.trips.length = 0;
    engine.streetTsid = EVENT_HALL_TSID;
    hostEventFeature.onStreetEnter({ tsid: EVENT_HALL_TSID }, engine);
    await new Promise((r) => setTimeout(r, 380));
    assert.equal(engine.trips.length, 1);
    assert.equal(engine.trips[0].tsid, INTERROGATION_FALLBACK.tsid);
  });

  it('#2118: Show Stage adds standable one-way platform lines, updates on move, and clears on street exit', () => {
    const { engine } = makeHallEngine({ mode: 'solo' });
    const floorY = EVENT_HALL_FLOOR_Y - EVENT_HALL_BOUNDS.t; // 790
    const centerX = 0 - EVENT_HALL_BOUNDS.l; // 900

    hostEventFeature._setActive(runningPartyHallEvent({
      solo: true,
      pieces: [{ slot: 'table', piece: 'show_stage', x: 0 }],
    }));
    hostEventFeature.onStreetEnter(engine.street, engine);

    const stagePlats = engine.platforms.filter((p) => String(p.id || '').startsWith('ev_decor_plat_'));
    assert.equal(stagePlats.length, 3, 'show_stage adds 3 segments from FURNITURE_PLATS 591');
    for (const p of stagePlats) {
      assert.equal(isStandable(p), true);
      assert.equal(isItemSolid(p), true);
      assert.equal(isSolidFromBelow(p), false, 'one-way jump-through platform');
      assert.equal(p.pcPerm, -1);
      assert.equal(p.pc_perm, -1);
      assert.equal(p.itemPerm, -1);
      assert.equal(p.item_perm, -1);
      assert.equal(p.reachOpen, true);
      assert.ok(p.x1 < p.x2);
    }

    // Center deck sits ~59 px above the floor and resolves as standable ground.
    const hit = resolveGround(engine.platforms, centerX, floorY - 59, 0);
    assert.ok(hit && String(hit.platform.id).startsWith('ev_decor_plat_'), `expected stage platform hit, got ${hit?.platform?.id}`);
    assert.ok(hit.y >= floorY - 65 && hit.y <= floorY - 55, `stage deck y=${hit.y} near floorY-59 (${floorY - 59})`);

    // Moving the stage replaces old lines instead of leaking duplicates.
    hostEventFeature._setActive(runningPartyHallEvent({
      solo: true,
      pieces: [{ slot: 'table', piece: 'show_stage', x: 200 }],
    }));
    hostEventFeature.onStreetEnter(engine.street, engine);
    const movedPlats = engine.platforms.filter((p) => String(p.id || '').startsWith('ev_decor_plat_'));
    assert.equal(movedPlats.length, 3);
    assert.equal(resolveGround(engine.platforms, centerX + 200, floorY - 59, 0)?.platform.id.startsWith('ev_decor_plat_'), true);
    assert.equal(resolveGround(engine.platforms, centerX, floorY - 59, 0), null, 'old stage position no longer has a platform');

    // Leaving the street clears all ev_decor_plat_* lines and preserves ev_hall_floor.
    hostEventFeature.onStreetClear(engine);
    assert.equal(engine.platforms.filter((p) => String(p.id || '').startsWith('ev_decor_plat_')).length, 0);
    assert.deepEqual(engine.platforms.map((p) => p.id), ['ev_hall_floor']);
  });
});
