/**
 * Regression tests for Host an Event / Disco Party bugs (#1508 & #1509):
 *   A. shared-street.js accepts PARTY_EV_<hex> without loosening other prefixes
 *   B. host-event-feature.js gathering HUD filters falsy nodes (no "nullnull")
 *   C. Global #event=<code> invite links preserve msg.event, open in-place via
 *      EVENT_LINK_EVENT, and consume/clear location.hash cleanly
 *   D. Decoration Mode preserves open swap popover across Move clicks and
 *      echoed msg:event_state, and clamps row.x to venue bounds
 *   E. House Radio in Party Hall syncs immediately (vineRadioSync + now),
 *      refreshes music on NO_MUSIC streets when streetMusicNow() is null, and
 *      uses host-aware copy with no em/en-dashes
 *   F. Snaps in Party Hall: Snaps.php accepts host_event / venue labels and
 *      rejects private event TSIDs as public streets; host-event-feature CSS
 *      hides overlays under :root.camera-mode-on; snaps-feature opens Camera
 *      Mode on transient instances instead of Snap Travel refusal
 */
import assert from 'node:assert/strict';
import { afterEach, beforeEach, describe, it } from 'node:test';
import { execFileSync } from 'node:child_process';
import { readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

import { joinableStreet, sharedStreet } from '../public/js/shared-street.js?v=db8ffbbe';
import {
  EVENT_LINK_EVENT,
  HOME_HOSTS,
  appendLinkedText,
  bindChatLinks,
  homeHostsFor,
  readEventLink,
} from '../public/js/chat-links.js?v=b227b1a5';
import { hostEventFeature } from '../public/js/features/host-event-feature.js?v=e0c7c1b8';
import { radioFeature } from '../public/js/features/vine-radio-feature.js?v=2d3bdecf';
import { setAmbientMusicConfig } from '../public/js/ambient-music.js?v=e3e11f77';
import { snapsFeature } from '../public/js/features/snaps-feature.js?v=1ca6081a';
import { groupsFeature } from '../public/js/features/groups-feature.js?v=23f3bfd6';
import { EVENT_HALL_TSID, EVENT_STAFF_TSID } from '../public/js/host-event.js?v=1ee27fb6';
import { FakeEl, page } from './social-fake-dom.js';
import { SITE_DIR, skipWithoutSite } from '../tools/repos.mjs';
import { PHP, phpSkip } from './php.js';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');
const read = (p) => readFileSync(join(root, p), 'utf8');
const flush = async () => { for (let i = 0; i < 6; i++) await new Promise((r) => setImmediate(r)); };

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
      this.width = 0;
      this.height = 0;
      this.anchor = { set() {} };
      this.scale = { set() {} };
      this.skew = { x: 0, y: 0 };
    }
    addChild(...kids) {
      for (const k of kids) { k.parent = this; this.children.push(k); }
      return this;
    }
    addChildAt(k, i) { k.parent = this; this.children.splice(i, 0, k); return k; }
    removeChild(k) { this.children = this.children.filter((c) => c !== k); k.parent = null; }
    destroy() { this.destroyed = true; }
    on(ev, fn) { (this.listeners[ev] ||= []).push(fn); }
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
      this.width = 64;
      this.height = 64;
    }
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

function makeRtClient() {
  const listeners = new Map();
  const sent = [];
  return {
    state: 'online',
    me: { id: 10, name: 'HostGlitch' },
    sent,
    on(ev, fn) {
      if (!listeners.has(ev)) listeners.set(ev, []);
      listeners.get(ev).push(fn);
      return () => { listeners.set(ev, (listeners.get(ev) || []).filter((f) => f !== fn)); };
    },
    emit(ev, msg) {
      for (const fn of listeners.get(ev) || []) fn(msg);
    },
    send(kind, payload) {
      sent.push([kind, payload]);
      return true;
    },
  };
}

function makeDomEnv() {
  const t = page();
  const origCreate = t.doc.createElement.bind(t.doc);
  t.doc.createElement = (tag) => {
    const n = origCreate(tag);
    if (String(tag).toLowerCase() === 'canvas') {
      n.getContext = () => ({ clearRect() {}, fillRect() {}, drawImage() {}, getImageData: () => ({ data: new Uint8ClampedArray(4), width: 1, height: 1 }) });
    }
    return n;
  };
  t.doc.head.appendChild = (c) => { t.doc.head.append(c); return c; };
  t.doc.body.appendChild = (c) => { t.doc.body.append(c); return c; };
  t.doc.documentElement = new FakeEl('html');
  t.doc.baseURI = 'https://groddleafternoon.com/play/online/';
  const winListeners = new Map();
  const win = {
    innerWidth: 1280,
    innerHeight: 800,
    CustomEvent: class CustomEvent {
      constructor(type, init = {}) {
        this.type = type;
        this.detail = init.detail;
        this.cancelable = Boolean(init.cancelable);
        this.defaultPrevented = false;
      }
      preventDefault() { if (this.cancelable) this.defaultPrevented = true; }
    },
    addEventListener(type, fn) {
      if (!winListeners.has(type)) winListeners.set(type, []);
      winListeners.get(type).push(fn);
    },
    removeEventListener(type, fn) {
      winListeners.set(type, (winListeners.get(type) || []).filter((f) => f !== fn));
    },
    dispatchEvent(ev) {
      for (const fn of winListeners.get(ev.type) || []) fn(ev);
      return !ev.defaultPrevented;
    },
  };
  return { t, win };
}

describe('Bug A: shared-street.js accepts PARTY_EV_<hex>', () => {
  const streetExists = (s) => s === 'GLI2V0UN7RD1T2J';

  it('accepts Host an Event PARTY_EV_<hex> street IDs and rejects malformed or solo ones', () => {
    assert.equal(joinableStreet('PARTY_EV_A1B2C3D4E5F6', { streetExists }), true);
    assert.equal(joinableStreet('PARTY_EV_1', { streetExists }), true);
    assert.equal(joinableStreet('PARTY_ABC123', { streetExists }), true);
    assert.equal(joinableStreet('LAB_TESTERS', { streetExists }), true);

    assert.equal(joinableStreet('PARTY_EV_', { streetExists }), false);
    assert.equal(joinableStreet('PARTY_EV_SOLO_123456', { streetExists }), false);
    assert.equal(joinableStreet('PARTY_FOO_BAR', { streetExists }), false);
    assert.equal(joinableStreet('RACE_1_2', { streetExists }), false);
    assert.equal(joinableStreet('PARADISE_1', { streetExists }), false);

    const engine = {
      player: { id: 1 },
      streetTsid: EVENT_HALL_TSID,
      transientInstance: () => true,
      streetExists,
      query: (k) => (k === 'realtimeStreet' ? 'PARTY_EV_A1B2C3D4E5F6' : null),
    };
    assert.equal(sharedStreet(engine), 'PARTY_EV_A1B2C3D4E5F6');
  });
});

describe('Bug B: gathering HUD filters falsy nodes (no "nullnull")', () => {
  const saved = {};
  beforeEach(() => {
    for (const k of ['document', 'window']) saved[k] = globalThis[k];
    const { t, win } = makeDomEnv();
    globalThis.document = t.doc;
    globalThis.window = win;
    hostEventFeature._reset();
  });
  afterEach(() => {
    hostEventFeature._reset();
    for (const [k, v] of Object.entries(saved)) {
      if (v === undefined) delete globalThis[k];
      else globalThis[k] = v;
    }
  });

  it('renders no "null" text for non-host multiplayer guests during gathering', () => {
    hostEventFeature._setActive({
      id: 5,
      code: 'ABCD1234',
      street: 'PARTY_EV_A1B2C3D4E5F6',
      hostId: 99,
      hostName: 'Host',
      title: 'Disco Party',
      style: 'disco',
      venue: 'party_hall',
      minGuests: 3,
      phase: 'gathering',
      guests: [{ id: 99, name: 'Host', host: true }, { id: 10, name: 'Guest' }],
      coming: [],
      fillUntil: Date.now() + 600_000,
      solo: false,
    });
    const engine = {
      mode: 'multiplayer',
      streetTsid: EVENT_HALL_TSID,
      player: { id: 10, name: 'Guest' },
    };
    const bar = hostEventFeature._renderHud(engine, Date.now());
    assert.ok(bar);
    assert.doesNotMatch(bar.textContent, /null/i);
    assert.match(bar.textContent, /Waiting for guests/);
    assert.match(bar.textContent, /2 here/);
    assert.match(bar.textContent, /Leave/);
  });
});

describe('Bug C: Global #event=<code> invite links join in-place and clear hash', () => {
  const saved = {};
  let env;
  beforeEach(() => {
    for (const k of ['document', 'window', 'location', 'history', 'CustomEvent', 'localStorage']) saved[k] = globalThis[k];
    env = makeDomEnv();
    globalThis.document = env.t.doc;
    globalThis.window = env.win;
    globalThis.CustomEvent = env.win.CustomEvent;
    hostEventFeature._reset();
  });
  afterEach(() => {
    hostEventFeature._reset();
    for (const [k, v] of Object.entries(saved)) {
      if (v === undefined) delete globalThis[k];
      else globalThis[k] = v;
    }
  });

  it('chat-links marks home #event=<code> links and dispatches cancelable EVENT_LINK_EVENT in-place', async () => {
    assert.equal(readEventLink('https://groddleafternoon.com/play/online/#event=ab12cd34'), 'AB12CD34');
    assert.equal(readEventLink('https://groddle.localhost/play/online/#event=ab12cd34', { homeHosts: homeHostsFor('groddle.localhost') }), 'AB12CD34');
    assert.equal(readEventLink('https://evil.example/play/online/#event=ab12cd34'), '');
    assert.equal(readEventLink('https://groddleafternoon.com/contribute/'), '');

    const fetched = [];
    const engine = {
      mode: 'multiplayer',
      started: true,
      streetTsid: 'GLI2V0UN7RD1T2J',
      player: { id: 10, name: 'Guest' },
      account: {
        async hostEventByCode(code) {
          fetched.push(code);
          return {
            event: {
              id: 7,
              code,
              hostId: 99,
              hostName: 'Ada',
              title: 'Disco Night',
              style: 'disco',
              venue: 'party_hall',
              phase: 'gathering',
              minGuests: 3,
              have: 1,
              need: 3,
              fillUntil: Date.now() + 300_000,
            },
          };
        },
      },
      toast() {},
    };
    hostEventFeature.init(engine);
    bindChatLinks(env.t.game, { doc: env.t.doc, win: env.win });

    const log = new FakeEl('div');
    env.t.game.append(log);
    appendLinkedText(log, 'Join us at https://groddleafternoon.com/play/online/#event=ab12cd34 now!', { doc: env.t.doc, homeHosts: HOME_HOSTS });
    const a = log.children.find((c) => c.tagName === 'A');
    assert.equal(a.getAttribute('data-event-link'), 'AB12CD34');

    const clickEv = a.dispatch('click', { detail: 1, button: 0 });
    assert.equal(clickEv.defaultPrevented, true, 'plain click is handled in-place without opening a new tab');
    assert.equal(clickEv.stopped, true);
    await flush();
    assert.deepEqual(fetched, ['AB12CD34']);
    assert.ok(env.t.doc.body.querySelector('[data-hev-modal]'), 'guest invite card modal opens in-place');
  });

  it('checkHashLink consumes #event=<code> and clears location.hash via history.replaceState', async () => {
    const replaced = [];
    globalThis.location = { pathname: '/play/online/', search: '?x=1', hash: '#event=xy78zw90', origin: 'https://groddleafternoon.com', hostname: 'groddleafternoon.com' };
    globalThis.history = {
      replaceState(_st, _t, url) {
        replaced.push(url);
        globalThis.location.hash = '';
      },
    };
    const fetched = [];
    const engine = {
      mode: 'multiplayer',
      started: true,
      player: { id: 10, name: 'Guest' },
      account: {
        async hostEventByCode(code) {
          fetched.push(code);
          return { event: { id: 8, code, hostId: 99, hostName: 'Ada', title: 'Disco', style: 'disco', venue: 'party_hall', phase: 'running', endsAt: Date.now() + 600_000 } };
        },
      },
      toast() {},
    };
    await hostEventFeature._checkHashLink(engine);
    assert.deepEqual(replaced, ['/play/online/?x=1']);
    assert.equal(globalThis.location.hash, '');
    assert.deepEqual(fetched, ['XY78ZW90']);
  });

  it('groups-feature preserves msg.event on channel_note and wires an in-game #event=<code> link', () => {
    const prevFetch = globalThis.fetch;
    globalThis.fetch = async () => ({ ok: true, status: 200, headers: { get: () => null }, json: async () => ({ groups: [], invites: [], channels: { global: true }, max: 20 }), text: async () => '' });
    try {
      globalThis.location = { origin: 'https://groddleafternoon.com', hostname: 'groddleafternoon.com' };
      const pushed = [];
      const sets = [];
      const rt = makeRtClient();
      const dock = new FakeEl('div');
      dock.id = 'local-chat-dock';
      const form = new FakeEl('form');
      form.id = 'local-chat-form';
      const input = new FakeEl('input');
      input.id = 'local-chat-input';
      form.append(input);
      dock.append(form);
      env.t.doc.body.append(dock);

      const social = {
        showing: 'global',
        has: () => true,
        channel() {},
        setLines(ch, lines) { sets.push([ch, lines]); },
        push(ch, line) { pushed.push([ch, line]); },
        onTab() {},
        select() {},
        drop() {},
      };
      const engine = {
        mode: 'multiplayer',
        started: true,
        social,
        setData() {},
        query: (k) => (k === 'realtimeClient' ? rt : null),
        toast() {},
      };
      groupsFeature.onTick(16, Date.now(), engine);
      rt.emit('msg:channel_joined', {
        channel: 'global',
        history: [{ note: true, text: 'Old event notice.', event: { id: 1, code: 'HIST1234', title: 'Old' } }],
      });
      const histLines = sets.find(([ch]) => ch === 'global')?.[1] || [];
      assert.equal(histLines[0]?.event?.code, 'HIST1234');
      assert.match(histLines[0]?.text || '', /https:\/\/groddleafternoon\.com\/play\/online\/#event=HIST1234/);

      rt.emit('msg:channel_note', {
        channel: 'global',
        text: 'Ada is hosting Disco Night (0 of 3 guests needed).',
        event: { id: 42, code: 'LIVE5678', title: 'Disco Night' },
      });
      assert.equal(pushed.length, 1);
      const [ch, line] = pushed[0];
      assert.equal(ch, 'global');
      assert.equal(line.note, true);
      assert.equal(line.event?.code, 'LIVE5678');
      assert.match(line.text, /https:\/\/groddleafternoon\.com\/play\/online\/#event=LIVE5678/);
    } finally {
      if (prevFetch === undefined) delete globalThis.fetch;
      else globalThis.fetch = prevFetch;
    }
  });
});

describe('Bug D: Decoration Mode preserves swapCard across Move & echoed event_state and clamps x', () => {
  const saved = {};
  let env;
  beforeEach(() => {
    for (const k of ['document', 'window', 'PIXI']) saved[k] = globalThis[k];
    env = makeDomEnv();
    globalThis.document = env.t.doc;
    globalThis.window = env.win;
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

  it('keeps swapCard open on Move clicks, clamps x to venue bounds, and survives echoed msg:event_state', async () => {
    const PIXI = globalThis.PIXI;
    const rt = makeRtClient();
    const patches = [];
    let resolvePatch;
    const engine = {
      mode: 'multiplayer',
      started: true,
      PIXI,
      entityLayer: new PIXI.Container(),
      streetTsid: EVENT_HALL_TSID,
      player: { id: 10, name: 'HostGlitch' },
      register: (t) => t,
      unregister() {},
      toast() {},
      query: (k) => (k === 'realtimeClient' ? rt : null),
      account: {
        updateHostEvent(id, body) {
          patches.push({ id, body: JSON.parse(JSON.stringify(body)) });
          return new Promise((r) => { resolvePatch = r; });
        },
      },
    };
    const ev = {
      id: 12,
      code: 'DECO1234',
      street: 'PARTY_EV_ABCDEF123456',
      hostId: 10,
      hostName: 'HostGlitch',
      title: 'Disco Night',
      style: 'disco',
      venue: 'party_hall',
      phase: 'prep',
      decor: {
        pieces: [{ slot: 'ceiling_center', piece: 'disco_ball', x: -800 }],
        swatches: { wall: 'black_dots', floor: 'dark_dance', ceiling: 'night_sky' },
      },
    };
    hostEventFeature._setActive(ev);
    hostEventFeature.onTick(16, Date.now(), engine);
    hostEventFeature.onStreetEnter({ tsid: EVENT_HALL_TSID }, engine);

    const card = hostEventFeature._openSwapCard(engine, 0);
    assert.ok(card);
    const moveLeft = card.querySelector('[data-hev-move="left"]');
    const moveRight = card.querySelector('[data-hev-move="right"]');
    assert.ok(moveLeft && moveRight);

    // Move left from -800 -> clamped to -796 (#2332: Party Hall inner wall 844 minus disco_ball half-width 48)
    moveLeft.click();
    assert.equal(hostEventFeature.activeHostEvent().decor.pieces[0].x, -796);
    assert.equal(hostEventFeature._swapCard(), card, 'swapCard stays open after Move click');
    assert.equal(patches.length, 1);

    // Move right while PATCH is still in-flight -> -756; stale echo with -796 must not overwrite or close card
    moveRight.click();
    assert.equal(hostEventFeature.activeHostEvent().decor.pieces[0].x, -756);
    rt.emit('msg:event_state', {
      event: {
        ...ev,
        decor: { ...ev.decor, pieces: [{ slot: 'ceiling_center', piece: 'disco_ball', x: -796 }] },
      },
    });
    assert.equal(hostEventFeature._swapCard(), card, 'swapCard stays open across echoed msg:event_state');
    assert.equal(hostEventFeature.activeHostEvent().decor.pieces[0].x, -756, 'in-flight move not yanked back by stale echo');

    // Finish PATCH and receive normal echoed msg:event_state -> card stays open and further Move updates new row object
    resolvePatch?.({ ok: true });
    await flush();
    rt.emit('msg:event_state', {
      event: {
        ...ev,
        decor: { ...ev.decor, pieces: [{ slot: 'ceiling_center', piece: 'disco_ball', x: -756 }] },
      },
    });
    assert.equal(hostEventFeature._swapCard(), card, 'swapCard stays open after settled echo');
    moveRight.click();
    assert.equal(hostEventFeature.activeHostEvent().decor.pieces[0].x, -716, 'Move button mutates live row after event_state replacement');
  });
});

describe('Bug E: House Radio sync in Party Hall & host-aware copy', () => {
  const saved = {};
  beforeEach(() => {
    for (const k of ['document', 'window', 'PIXI']) saved[k] = globalThis[k];
    const { t, win } = makeDomEnv();
    globalThis.document = t.doc;
    globalThis.window = win;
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

  it('calls vineRadioSync and sets now alongside at on radio updates and messages', () => {
    const rt = makeRtClient();
    let syncCalls = 0;
    const engine = {
      mode: 'multiplayer',
      started: true,
      streetTsid: EVENT_HALL_TSID,
      player: { id: 10, name: 'HostGlitch' },
      query(k) {
        if (k === 'realtimeClient') return rt;
        if (k === 'vineRadioSync') { syncCalls += 1; return true; }
        return null;
      },
      toast() {},
    };
    hostEventFeature._setActive({
      id: 20,
      code: 'RADI1234',
      street: 'PARTY_EV_112233445566',
      hostId: 10,
      hostName: 'HostGlitch',
      title: 'Disco Night',
      style: 'disco',
      venue: 'party_hall',
      phase: 'running',
      decor: { pieces: [{ slot: 'game', piece: 'house_radio', x: -260 }] },
    });
    hostEventFeature.onTick(16, Date.now(), engine);

    assert.equal(hostEventFeature.partyRadioSet({ on: true, pick: 'region:58' }, engine), true);
    const r = hostEventFeature.activeHostEvent().radio;
    assert.equal(r.on, true);
    assert.equal(r.pick, 'region:58');
    assert.ok(r.at > 0 && r.now >= r.at, 'partyRadioSet includes now alongside at');
    assert.equal(syncCalls, 1);

    rt.emit('msg:event_radio', {
      id: 20,
      radio: { on: true, pick: 'region:76', by: 'Guest', at: Date.now() - 4000, now: Date.now(), locked: false },
    });
    assert.equal(syncCalls, 2);
    const pr = hostEventFeature.partyRadio(engine, { tsid: EVENT_HALL_TSID });
    assert.equal(pr.state.pick, 'region:76');
    assert.ok(pr.seek >= 3.9 && pr.seek < 6, `seek synced cleanly (${pr.seek})`);
  });

  it('vine-radio-feature refreshes street music when streetMusicNow() is null on NO_MUSIC streets and uses host-aware copy', () => {
    setAmbientMusicConfig(JSON.parse(read('public/assets/content/ambient-music.json')));
    let refreshed = 0;
    const PIXI = globalThis.PIXI;
    const engine = {
      PIXI,
      entityLayer: new PIXI.Container(),
      streetTsid: EVENT_HALL_TSID,
      street: { tsid: EVENT_HALL_TSID, musicFile: 'NO_MUSIC' },
      player: { x: 0, y: 0 },
      register: (t) => t,
      unregister() {},
      setData() {},
      setStreetMusicNear() {},
      streetMusicNow: () => null,
      refreshStreetMusic() { refreshed += 1; },
      query: (k) => (k === 'partyRadio'
        ? { mode: 'party', state: { on: true, pick: 'region:58', blocks: [] }, x: 640, y: 790, scale: 0.72, radio: { on: true, pick: 'region:58', at: 1000, now: 2000 }, keeper: false, may: true, seek: 1, name: 'Disco Night' }
        : null),
    };
    radioFeature._sync(engine);
    assert.equal(refreshed, 1, 'refreshStreetMusic runs even when ambientPlaylistState/streetMusicNow() is null');
    radioFeature.onStreetClear(engine);

    const src = read('public/js/features/vine-radio-feature.js');
    assert.doesNotMatch(src, /only the birthday Glitch/i);
    assert.match(src, /only the host or an administrator/);
    assert.match(src, /Only the host and administrators/);
    const partyBlock = src.slice(src.indexOf('const PARTY_TEXT'), src.indexOf('});', src.indexOf('const PARTY_TEXT')));
    assert.doesNotMatch(partyBlock, /[—–]/, 'no em/en-dashes in PARTY_TEXT');
  });
});

describe('Bug F: Snaps in Party Hall (Snaps.php, camera-mode CSS, Camera pack verb)', () => {
  const saved = {};
  beforeEach(() => {
    for (const k of ['document', 'window', 'GRODDLE_MP_BOOT']) saved[k] = globalThis[k];
    const { t, win } = makeDomEnv();
    globalThis.document = t.doc;
    globalThis.window = win;
    globalThis.GRODDLE_MP_BOOT = { nonce: 'abc123' };
  });
  afterEach(() => {
    for (const [k, v] of Object.entries(saved)) {
      if (v === undefined) delete globalThis[k];
      else globalThis[k] = v;
    }
  });

  it('host-event-feature hides .hev-pill and .hev-tray under :root.camera-mode-on', () => {
    const src = read('public/js/features/host-event-feature.js');
    assert.match(src, /:root\.camera-mode-on\s+\.hev-pill/);
    assert.match(src, /:root\.camera-mode-on\s+\.hev-tray/);
  });

  it('snaps-feature opens Camera Mode from Camera pack item on transient instances instead of Snap Travel', () => {
    let openedCamera = 0;
    const toasts = [];
    const engine = {
      mode: 'multiplayer',
      started: true,
      inv: { camera: 1 },
      pc: { imaginationUpgrades: ['snapshotting'], level: 10 },
      streetTsid: EVENT_HALL_TSID,
      transientInstance: () => true,
      hasBuff: () => false,
      setData() {},
      toast: (m) => toasts.push(m),
      query: (k) => (k === 'openCameraMode' ? ((openedCamera += 1), true) : null),
    };
    snapsFeature.init(engine);
    const verbs = snapsFeature.packVerbs('camera', engine);
    assert.equal(verbs.length, 1);
    assert.equal(verbs[0].id, 'camera_mode');
    assert.equal(verbs[0].primary, true);
    assert.equal(snapsFeature.runPackVerb('camera', 'camera_mode', engine), true);
    assert.equal(openedCamera, 1);
    assert.equal(snapsFeature.runPackVerb('camera', 'take_picture', engine), true);
    assert.equal(openedCamera, 2);
    assert.deepEqual(toasts, []);
  });

  it('Snaps.php accepts host_event / venue places and rejects private event TSIDs as public streets', { skip: skipWithoutSite || phpSkip() }, () => {
    const script = `
      namespace Minn\\Extension { class Seams {} }
      namespace Minn {
        class RestError extends \\RuntimeException {
          public string $errorCode;
          public int $status;
          public function __construct(string $code, string $msg = '', int $status = 400) {
            parent::__construct($msg);
            $this->errorCode = $code;
            $this->status = $status;
          }
        }
      }
      namespace {
        require ${JSON.stringify(join(SITE_DIR, 'src/Snaps.php'))};
        $minn = new Minn\\Extension\\Seams();
        $places = [
          'host_event' => Groddle\\Minn\\Snaps::place($minn, 'host_event'),
          'hall' => Groddle\\Minn\\Snaps::place($minn, ${JSON.stringify(EVENT_HALL_TSID)}),
          'staff' => Groddle\\Minn\\Snaps::place($minn, ${JSON.stringify(EVENT_STAFF_TSID)}),
          'lab' => Groddle\\Minn\\Snaps::place($minn, 'tester_lab'),
          'bad' => Groddle\\Minn\\Snaps::place($minn, 'random_string'),
        ];
        $rejected = [];
        foreach (['GIFTESTERSLAB01', ${JSON.stringify(EVENT_HALL_TSID)}, ${JSON.stringify(EVENT_STAFF_TSID)}] as $tsid) {
          try {
            Groddle\\Minn\\Snaps::street($tsid);
            $rejected[$tsid] = false;
          } catch (Minn\\RestError $e) {
            $rejected[$tsid] = $e->errorCode;
          }
        }
        echo json_encode(['places' => $places, 'rejected' => $rejected]);
      }
    `;
    const out = JSON.parse(execFileSync(PHP, ['-r', script], { encoding: 'utf8' }));
    assert.equal(out.places.host_event, 'Party Hall');
    assert.equal(out.places.hall, 'Party Hall');
    assert.equal(out.places.staff, 'Staff Room');
    assert.equal(out.places.lab, "The Testers' Lab");
    assert.equal(out.places.bad, '');
    assert.equal(out.rejected.GIFTESTERSLAB01, 'groddle_snap_street');
    assert.equal(out.rejected[EVENT_HALL_TSID], 'groddle_snap_street');
    assert.equal(out.rejected[EVENT_STAFF_TSID], 'groddle_snap_street');
  });
});
