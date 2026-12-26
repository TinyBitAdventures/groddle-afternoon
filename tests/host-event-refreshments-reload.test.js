/**
 * Red-team finding before v0.115.0: party refreshments a guest has enjoyed at a hosted event lived only
 * in memory, so a reload (or an online re-login) and a rejoin with the invite link gave 3 more servings,
 * again and again, for the whole event. The servings now go in the player's save, keyed by event id,
 * and entries for events that are over (or older than a day) are pruned so the save does not grow.
 */
import assert from 'node:assert/strict';
import { afterEach, describe, it } from 'node:test';

import {
  EVENT_HALL_TSID,
  EVENT_REFRESHMENT_MAX_SERVINGS,
  HOST_EVENT_FEATURE_ID,
  HOST_EVENT_TEXT,
  loadTakenRefreshments,
  saveTakenRefreshments,
} from '../public/js/host-event.js?v=00122777';
import { hostEventFeature } from '../public/js/features/host-event-feature.js?v=4f86948c';
import { createFeatureHost } from '../public/js/feature-host.js?v=b970334f';

const HOUR = 60 * 60 * 1000;

function makeFakePixi() {
  class FakeObj {
    constructor() {
      this.children = [];
      this.parent = null;
      this.listeners = {};
      this.x = 0;
      this.y = 0;
      this.zIndex = 0;
      this.alpha = 1;
      this.visible = true;
      this.rotation = 0;
      this.width = 0;
      this.height = 0;
      this.anchor = { set() {} };
      this.scale = { set() {} };
    }
    addChild(...kids) {
      for (const k of kids) { k.parent = this; this.children.push(k); }
      return this;
    }
    addChildAt(k, i) { k.parent = this; this.children.splice(i, 0, k); return k; }
    removeChild(k) { this.children = this.children.filter((c) => c !== k); k.parent = null; }
    destroy() {}
    on(ev, fn) { (this.listeners[ev] ||= []).push(fn); }
    rect() { return this; }
    roundRect() { return this; }
    circle() { return this; }
    ellipse() { return this; }
    fill() { return this; }
    stroke() { return this; }
  }
  class FakeTexture {
    constructor(opts = {}) { Object.assign(this, opts); this.width = 64; this.height = 64; }
    on() {}
  }
  FakeTexture.EMPTY = new FakeTexture();
  FakeTexture.from = () => new FakeTexture();
  class FakeImageSource {
    constructor(opts = {}) { Object.assign(this, opts); }
    update() {}
  }
  return {
    Container: FakeObj,
    Graphics: FakeObj,
    Sprite: FakeObj,
    Text: FakeObj,
    Texture: FakeTexture,
    ImageSource: FakeImageSource,
    Rectangle: class Rectangle { constructor(x, y, w, h) { Object.assign(this, { x, y, w, h }); } },
  };
}

/** A guest's page in the Party Hall: the feature host (the save path), an engine and its targets. */
function bootGuestPage(seedSlices = null) {
  const PIXI = makeFakePixi();
  globalThis.PIXI = PIXI;
  const registered = [];
  const host = createFeatureHost([hostEventFeature]);
  if (seedSlices) host.restore(seedSlices);
  const engine = {
    PIXI,
    mode: 'solo',
    streetTsid: EVENT_HALL_TSID,
    entityLayer: new PIXI.Container(),
    inv: {},
    pc: { energy: 10, energyMax: 100, mood: 10, moodMax: 100, currants: 500 },
    saves: 0,
    register(entry) { registered.push(entry); return entry; },
    unregister(entry) { const i = registered.indexOf(entry); if (i >= 0) registered.splice(i, 1); },
    toast() {},
    pushActivity() {},
    playSound() {},
    refreshHud() {},
    query() { return null; },
    save() { this.saves += 1; return true; },
  };
  return { host, engine, registered };
}

function joinEvent(page, now = Date.now()) {
  hostEventFeature._setActive({
    id: 4242,
    code: 'PARTY1',
    style: 'disco',
    venue: 'party_hall',
    phase: 'running',
    title: 'Disco Night',
    hostId: 1,
    startedAt: now - 10 * 60 * 1000,
    endsAt: now + 50 * 60 * 1000,
  });
  hostEventFeature.onStreetEnter({ tsid: EVENT_HALL_TSID }, page.engine);
  const dishes = page.registered.filter((t) => t.classId === 'host_event_refreshment');
  assert.ok(dishes.length > EVENT_REFRESHMENT_MAX_SERVINGS, 'the Disco Party table has more dishes than the serving cap');
  return dishes;
}

/** Reload: the save is written, sent as JSON (local storage or the site), and a fresh page restores it. */
function reload(page) {
  const saved = JSON.parse(JSON.stringify(page.host.save()));
  hostEventFeature._reset();
  delete globalThis.PIXI;
  return bootGuestPage(saved);
}

function savedEvents(page) {
  return page.host.save()?.[HOST_EVENT_FEATURE_ID]?.refreshments || [];
}

describe('host event refreshments survive a reload (pre-v0.115.0 red team)', () => {
  afterEach(() => {
    hostEventFeature._reset();
    delete globalThis.PIXI;
  });

  it('keeps the 3 servings through a save round trip, so a reload and rejoin grants nothing more', () => {
    let page = bootGuestPage();
    let dishes = joinEvent(page);
    for (let i = 0; i < EVENT_REFRESHMENT_MAX_SERVINGS; i++) {
      assert.equal(hostEventFeature.verbsFor(dishes[i])[0].enabled, true, `dish ${i} is open before eating`);
      hostEventFeature.runVerb(dishes[i], 'enjoy', page.engine);
    }
    assert.equal(hostEventFeature.verbsFor(dishes[EVENT_REFRESHMENT_MAX_SERVINGS])[0].enabled, false, 'full after 3');
    assert.ok(page.engine.saves >= EVENT_REFRESHMENT_MAX_SERVINGS, 'each serving asks for a save right away');

    page = reload(page);
    dishes = joinEvent(page);

    const saved = savedEvents(page);
    assert.equal(saved.length, 1);
    assert.equal(saved[0].id, '4242');
    assert.equal(saved[0].keys.length, EVENT_REFRESHMENT_MAX_SERVINGS, 'still 3 servings after the reload');

    const fourth = hostEventFeature.verbsFor(dishes[EVENT_REFRESHMENT_MAX_SERVINGS])[0];
    assert.equal(fourth.enabled, false, 'a new dish stays closed after the reload');
    assert.equal(fourth.reason, HOST_EVENT_TEXT.refreshmentFull);
    assert.equal(hostEventFeature.verbsFor(dishes[0])[0].label, HOST_EVENT_TEXT.refreshmentEnjoyed);

    const before = { ...page.engine.pc };
    for (const dish of dishes) hostEventFeature.runVerb(dish, 'enjoy', page.engine);
    assert.equal(page.engine.pc.energy, before.energy, 'no energy after the reload');
    assert.equal(page.engine.pc.mood, before.mood, 'no mood after the reload');

    // And again: a second reload still holds the count.
    page = reload(page);
    joinEvent(page);
    assert.equal(savedEvents(page)[0].keys.length, EVENT_REFRESHMENT_MAX_SERVINGS);
  });

  it('a save that loads late (online re-login) adds to servings already taken on this page, never resets them', () => {
    const now = Date.now();
    let page = bootGuestPage();
    let dishes = joinEvent(page, now);
    hostEventFeature.runVerb(dishes[0], 'enjoy', page.engine);
    hostEventFeature.runVerb(dishes[1], 'enjoy', page.engine);
    const saved = JSON.parse(JSON.stringify(page.host.save()));

    hostEventFeature._reset();
    page = bootGuestPage();
    dishes = joinEvent(page, now);
    hostEventFeature.runVerb(dishes[2], 'enjoy', page.engine);
    page.host.restore(saved); // the account's save arrives after the guest is already in the room
    assert.equal(savedEvents(page)[0].keys.length, 3);
    assert.equal(hostEventFeature.verbsFor(dishes[3])[0].enabled, false);
  });

  it('visiting many other events does not wipe the current event (the old 12-event clear)', () => {
    const page = bootGuestPage();
    const dishes = joinEvent(page);
    for (let i = 0; i < EVENT_REFRESHMENT_MAX_SERVINGS; i++) hostEventFeature.runVerb(dishes[i], 'enjoy', page.engine);
    for (let n = 0; n < 20; n++) {
      hostEventFeature._setActive({ id: 5000 + n, style: 'disco', venue: 'party_hall', phase: 'running', startedAt: Date.now() });
      hostEventFeature.verbsFor({ classId: 'host_event_refreshment', state: { piece: dishes[0].state.piece, row: dishes[0].state.row, idx: dishes[0].state.idx } });
    }
    const again = joinEvent(page);
    assert.equal(hostEventFeature.verbsFor(again[EVENT_REFRESHMENT_MAX_SERVINGS])[0].enabled, false);
  });

  it('prunes events that are over or older than a day, and keeps the save small', () => {
    const now = Date.UTC(2026, 11, 19, 12, 0, 0);
    const slice = [
      { id: '1', keys: ['1:3:cake'], at: now - 30 * 60 * 1000, startedAt: now - 40 * 60 * 1000 },
      { id: '2', keys: ['2:3:cake'], at: now - 25 * HOUR },
      { id: '3', keys: ['3:3:cake'], at: now - 3.5 * HOUR, startedAt: now - 3.6 * HOUR },
      { id: '4', keys: ['4:3:cake'], at: now - 4 * HOUR },
      { id: '5', keys: ['5:3:cake', 'other:1:cake', 7], at: now - HOUR },
      { id: '6', keys: [], at: now },
      'junk',
      { id: '', keys: [':1:x'], at: now },
    ];
    const loaded = loadTakenRefreshments(slice, now);
    assert.deepEqual([...loaded.keys()].sort(), ['1', '5'], 'over (3, 4), a day old (2) and empty or bad entries go');
    assert.deepEqual([...loaded.get('5').keys], ['5:3:cake'], 'only keys for that event stay');

    const big = new Map();
    for (let i = 0; i < 200; i++) big.set(String(i), { keys: new Set([`${i}:1:cake`]), at: now - i * 1000, startedAt: 0 });
    const out = saveTakenRefreshments(big, now);
    assert.ok(out.length <= 40, 'capped');
    assert.equal(out[0].id, '0', 'the newest events are kept first');

    // An over event drops out of the save on the next write.
    const page = bootGuestPage({ [HOST_EVENT_FEATURE_ID]: { version: 1, refreshments: [{ id: '77', keys: ['77:1:cake'], at: Date.now() - 5 * HOUR }] } });
    assert.equal(savedEvents(page).length, 0);
  });
});
