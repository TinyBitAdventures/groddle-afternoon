/**
 * Mobile & Tablet Camera Mode discovery + Camera pack item secondary verb ("Open Camera Mode")
 * + Your Snaps touch empty-state copy and one-tap Camera Mode launcher.
 *
 * Run: node --test tests/camera-mobile-and-verb.test.js
 */
import assert from 'node:assert/strict';
import { afterEach, beforeEach, describe, it } from 'node:test';

import { SNAP_COPY, snapEmptyCopy } from '../public/js/snaps.js?v=6b6ed85c';
import { snapsFeature } from '../public/js/features/snaps-feature.js?fresh=mobile-cam-verb';
import {
  CAMERA_MENU_ID,
  CAMERA_PHONE_COPY,
  CAMERA_REFUSED,
  CAMERA_SNAP_COPY,
  isTouchCameraDevice,
} from '../public/js/features/camera-mode-feature.js?v=8b236701';

class FakeEl {
  constructor(tag) {
    this.tag = tag;
    this.attrs = {};
    this.children = [];
    this.listeners = {};
    this.parent = null;
    this.hidden = false;
    this.disabled = false;
    this.textContent = '';
    this.value = '';
    this.src = '';
    this.style = {};
    this.id = '';
    const cls = new Set();
    this.classList = {
      add: (c) => cls.add(c),
      remove: (c) => cls.delete(c),
      toggle: (c, on) => {
        if (on === undefined) { if (cls.has(c)) cls.delete(c); else cls.add(c); }
        else if (on) cls.add(c);
        else cls.delete(c);
      },
      contains: (c) => cls.has(c),
    };
  }
  set innerHTML(html) {
    this._innerHTML = html;
    // Populate elements needed by camera-mode-feature overlay
    if (html.includes('data-camera-done')) {
      const frame = new FakeEl('div'); frame.attrs.class = 'camera-mode-frame';
      const hint = new FakeEl('span'); hint.setAttribute('data-camera-hint', '');
      const whole = new FakeEl('button'); whole.setAttribute('data-camera-whole', ''); whole.hidden = true;
      const snap = new FakeEl('button'); snap.setAttribute('data-camera-snap', ''); snap.hidden = true;
      const done = new FakeEl('button'); done.setAttribute('data-camera-done', ''); done.hidden = true;
      this.replaceChildren(frame, hint, whole, snap, done);
    }
  }
  get innerHTML() { return this._innerHTML || ''; }
  setAttribute(k, v) {
    this.attrs[k] = String(v);
    if (k === 'hidden') this.hidden = true;
    if (k === 'disabled') this.disabled = true;
    if (k === 'id') this.id = String(v);
  }
  append(...kids) { for (const k of kids) { if (k && typeof k === 'object') { k.parent = this; this.children.push(k); } } }
  appendChild(k) { this.append(k); return k; }
  insertBefore(k) { this.append(k); }
  replaceChildren(...kids) { this.children = []; this.append(...kids); }
  remove() { if (this.parent) this.parent.children = this.parent.children.filter((c) => c !== this); this.parent = null; }
  addEventListener(type, fn) { (this.listeners[type] ||= []).push(fn); }
  fire(type, e = {}) { for (const fn of this.listeners[type] || []) fn({ target: this, stopPropagation() {}, preventDefault() {}, ...e }); }
  click() { if (!this.disabled) this.fire('click'); }
  focus() {}
  getBoundingClientRect() { return { bottom: 600, height: 600, width: 800 }; }
  querySelector(sel) { return this.all().find((n) => matches(n, sel)) || null; }
  all() { return this.children.flatMap((c) => [c, ...c.all()]); }
}

const matches = (n, sel) => {
  if (sel.startsWith('[')) return Object.hasOwn(n.attrs, sel.slice(1, -1).split('=')[0]);
  if (sel.startsWith('.')) return String(n.attrs.class || '').split(' ').includes(sel.slice(1));
  if (sel.startsWith('#')) return n.id === sel.slice(1);
  return n.tag === sel;
};

function fakeDocument() {
  const documentElement = new FakeEl('html');
  const body = new FakeEl('body');
  const head = new FakeEl('head');
  const gameRoot = new FakeEl('div');
  gameRoot.id = 'game-root';
  const more = new FakeEl('div');
  more.id = 'more-list';
  body.append(gameRoot, more);
  return {
    baseURI: 'https://groddle.localhost/',
    documentElement,
    body,
    head,
    createElement: (tag) => new FakeEl(tag),
    createTextNode: (t) => Object.assign(new FakeEl('#text'), { textContent: t }),
    getElementById: (id) => [body, head, ...body.all(), ...head.all()].find((n) => n.id === id) || null,
  };
}

function fakeWindow(extra = {}) {
  const on = {};
  return {
    on,
    addEventListener(type, fn) { (on[type] ||= []).push(fn); },
    removeEventListener() {},
    fire(type, ev) { for (const fn of on[type] || []) fn(ev); },
    ...extra,
  };
}

const flush = async () => { for (let i = 0; i < 4; i++) await new Promise((r) => setImmediate(r)); };

describe('isTouchCameraDevice', () => {
  it('returns true on phone, tablet, and coarse-pointer devices; false on desktop', () => {
    assert.equal(isTouchCameraDevice({ GRODDLE_DEVICE: 'phone' }), true);
    assert.equal(isTouchCameraDevice({ GRODDLE_DEVICE: 'tablet' }), true);
    assert.equal(isTouchCameraDevice({ matchMedia: (q) => ({ matches: q === '(pointer: coarse)' }) }), true);
    assert.equal(isTouchCameraDevice({ GRODDLE_DEVICE: 'computer', matchMedia: () => ({ matches: false }) }), false);
    assert.equal(isTouchCameraDevice({}), false);
    assert.equal(isTouchCameraDevice(null), false);
  });
});

describe('cameraModeFeature on tablet & openCameraMode query', () => {
  afterEach(() => {
    delete globalThis.window;
    delete globalThis.document;
    delete globalThis.GRODDLE_DEVICE;
    delete globalThis.matchMedia;
  });

  it('enables #menu-camera-btn, drag-to-look, Done, and Snap on tablet, and exposes openCameraMode(engine)', async () => {
    const win = fakeWindow({ GRODDLE_DEVICE: 'tablet', ontouchstart: null });
    globalThis.window = win;
    globalThis.GRODDLE_DEVICE = 'tablet';
    globalThis.document = fakeDocument();

    const { cameraModeFeature } = await import('../public/js/features/camera-mode-feature.js?fresh=tablet-cam');
    const canvas = { getBoundingClientRect: () => ({ width: 768, height: 1024 }) };
    const data = {};
    const looks = [];
    const toasts = [];
    let busyNow = false;
    let editingHome = false;
    const engine = {
      canvas,
      camera: { x: 400, w: 768 },
      worldW: 4000,
      learnedSkills: [],
      street: { noCameraMode: false },
      setData: (k, v) => { data[k] = v; },
      setCameraLook: (x, y) => looks.push([x, y]),
      playSound() {},
      toast: (m) => toasts.push(m),
      busy: () => busyNow,
      acting: () => false,
      query(name) {
        if (name === 'cameraSnapReady') return true;
        if (name === 'homeEditMode') return editingHome;
        return null;
      },
      param() { return null; },
    };

    cameraModeFeature.init(engine);
    assert.ok(globalThis.document.getElementById(CAMERA_MENU_ID), 'tablet gets #menu-camera-btn');
    assert.ok(win.on.touchmove?.length, 'tablet attaches touch drag listener');

    // Open via openCameraMode query
    const res = cameraModeFeature.openCameraMode(engine);
    assert.deepEqual(res, { ok: true });
    assert.equal(data.cameraMode, '1');
    assert.equal(cameraModeFeature.cameraModeActive(), true);

    const gameRoot = globalThis.document.getElementById('game-root');
    const doneBtn = gameRoot.querySelector('[data-camera-done]');
    const snapBtn = gameRoot.querySelector('[data-camera-snap]');
    const hint = gameRoot.querySelector('[data-camera-hint]');
    assert.equal(doneBtn.hidden, false, 'Done button visible on tablet');
    assert.equal(snapBtn.hidden, false, 'Snap button visible on tablet with card');
    assert.equal(hint.textContent, CAMERA_PHONE_COPY.hintRange);
    assert.equal(globalThis.document.documentElement.classList.contains('camera-mode-on'), true);

    // Drag to look works on tablet
    const touch = (x, y) => ({ identifier: 1, target: canvas, clientX: x, clientY: y });
    win.fire('touchstart', { changedTouches: [touch(300, 300)] });
    win.fire('touchmove', { changedTouches: [touch(240, 290)], cancelable: true, preventDefault() {} });
    assert.ok(Number(data.cameraLookX) > 0, 'tablet drag panned camera');
    win.fire('touchend', { changedTouches: [touch(240, 290)] });

    // Clicking Done exits Camera Mode
    doneBtn.click();
    assert.equal(data.cameraMode, '0');
    assert.equal(cameraModeFeature.cameraModeActive(), null);

    // Refuses cleanly when blocked or home editing
    editingHome = true;
    assert.deepEqual(cameraModeFeature.openCameraMode(engine), { ok: false, reason: 'home_editing' });
    editingHome = false;

    engine.street.noCameraMode = true;
    assert.deepEqual(cameraModeFeature.openCameraMode(engine), { ok: false, reason: 'here' });
    assert.equal(toasts.at(-1), CAMERA_REFUSED.here);
    engine.street.noCameraMode = false;

    busyNow = true;
    assert.deepEqual(cameraModeFeature.openCameraMode(engine), { ok: false, reason: 'now' });
    assert.equal(toasts.at(-1), CAMERA_REFUSED.now);
  });

  it('enables touch Camera Mode on coarse-pointer devices even when GRODDLE_DEVICE is unset', async () => {
    const win = fakeWindow({ matchMedia: (q) => ({ matches: q === '(pointer: coarse)' }) });
    globalThis.window = win;
    globalThis.matchMedia = win.matchMedia;
    globalThis.document = fakeDocument();

    const { cameraModeFeature } = await import('../public/js/features/camera-mode-feature.js?fresh=coarse-cam');
    const engine = {
      canvas: { getBoundingClientRect: () => ({ width: 800, height: 600 }) },
      camera: { x: 200, w: 800 },
      worldW: 4000,
      learnedSkills: [],
      setData() {},
      setCameraLook() {},
      playSound() {},
      busy: () => false,
      acting: () => false,
      query(name) { return name === 'cameraSnapReady' ? true : null; },
      param() { return null; },
    };

    cameraModeFeature.init(engine);
    assert.ok(globalThis.document.getElementById(CAMERA_MENU_ID), 'coarse pointer gets #menu-camera-btn');
    assert.deepEqual(cameraModeFeature.openCameraMode(engine), { ok: true });
    const gameRoot = globalThis.document.getElementById('game-root');
    assert.equal(gameRoot.querySelector('[data-camera-done]').hidden, false);
    assert.equal(gameRoot.querySelector('[data-camera-snap]').hidden, false);
  });
});

describe('Camera pack item secondary verb & Your Snaps touch discovery', () => {
  beforeEach(() => {
    globalThis.document = fakeDocument();
    globalThis.requestAnimationFrame = (fn) => fn();
    globalThis.GRODDLE_MP_BOOT = { nonce: 'abcdef0123' };
    globalThis.fetch = async (url) => {
      const path = new URL(url).pathname.replace(/^\/wp-json\/groddle\/v1\//, '');
      if (path === 'snaps') return { status: 200, ok: true, headers: { get: () => null }, json: async () => ({ snaps: [], max: 60 }), text: async () => '' };
      if (path === 'snaps/random') return { status: 200, ok: true, headers: { get: () => null }, json: async () => ({ snap: null }), text: async () => '' };
      return { status: 404, ok: false, headers: { get: () => null }, json: async () => ({}), text: async () => '' };
    };
  });

  afterEach(() => {
    delete globalThis.document;
    delete globalThis.requestAnimationFrame;
    delete globalThis.GRODDLE_MP_BOOT;
    delete globalThis.fetch;
    delete globalThis.groddleSnaps;
    delete globalThis.GRODDLE_DEVICE;
    delete globalThis.matchMedia;
  });

  function makeEngine(queries = []) {
    return {
      mode: 'multiplayer',
      started: true,
      inv: { camera: 1 },
      pc: { imaginationUpgrades: ['snapshotting'], level: 7 },
      player: { x: 100, y: 0 },
      street: { label: 'Groddle Meadow', hubName: 'Groddle Meadow' },
      streetTsid: 'GLI2V0UN7RD1T2J',
      dropTsid: 'GLI2V0UN7RD1T2J',
      buffs: new Set(),
      hasBuff(id) { return this.buffs.has(id); },
      toast() {},
      playSound() {},
      setData() {},
      query(name, ...args) {
        queries.push([name, args]);
        if (name === 'openCameraMode') return { ok: true };
        return null;
      },
    };
  }

  it('Camera pack item keeps Take a picture gag verb AND adds Open Camera Mode secondary verb', () => {
    const queries = [];
    const engine = makeEngine(queries);
    snapsFeature.init(engine);

    const verbs = snapsFeature.packVerbs('camera', engine);
    assert.equal(verbs.length, 2);
    assert.equal(verbs[0].id, 'take_picture');
    assert.equal(verbs[0].label, 'Take a picture');
    assert.equal(verbs[0].primary, true);
    assert.equal(verbs[1].id, 'camera_mode');
    assert.equal(verbs[1].label, 'Open Camera Mode');
    assert.equal(verbs[1].enabled, true);

    // Even when Camera is recharging, Open Camera Mode remains enabled
    engine.buffs.add('camera_recharging');
    const rechargingVerbs = snapsFeature.packVerbs('camera', engine);
    assert.equal(rechargingVerbs[0].enabled, false);
    assert.equal(rechargingVerbs[1].enabled, true);

    // Running camera_mode invokes openCameraMode query
    assert.equal(snapsFeature.runPackVerb('camera', 'camera_mode', engine), true);
    const openCalls = queries.filter((q) => q[0] === 'openCameraMode');
    assert.equal(openCalls.length, 1);
    assert.equal(openCalls[0][1][0], engine);
  });

  it('snapEmptyCopy returns touch-friendly copy on touch devices and keyboard copy on desktop', () => {
    assert.equal(
      snapEmptyCopy({ canTake: true, touch: true }),
      'No snaps yet. Open Menu -> Camera Mode, then tap Snap.',
    );
    assert.equal(
      snapEmptyCopy({ canTake: false, touch: true }),
      'No snaps yet. The Snapshottery upgrade lets you take them in Camera Mode.',
    );
    assert.equal(snapEmptyCopy({ canTake: true, touch: false }), SNAP_COPY.empty);
    assert.equal(snapEmptyCopy({ canTake: false, touch: false }), SNAP_COPY.emptyNoCard);
  });

  it('Your Snaps panel shows touch copy on phone/tablet and launches Camera Mode from header or empty state', async () => {
    globalThis.GRODDLE_DEVICE = 'phone';
    const queries = [];
    const engine = makeEngine(queries);
    snapsFeature.init(engine);

    globalThis.document.getElementById('snaps-btn').click();
    await flush();

    const win = globalThis.document.body.querySelector('[data-snaps-window]');
    assert.ok(win, 'Your snaps dialog opened');
    const note = win.querySelector('.snap-note');
    assert.equal(note.textContent, 'No snaps yet. Open Menu -> Camera Mode, then tap Snap.');

    // Header Camera Mode button closes album and opens Camera Mode
    const headerBtn = win.querySelector('[data-snaps-camera]');
    assert.ok(headerBtn, 'header Camera Mode button present');
    assert.equal(headerBtn.textContent, 'Camera Mode');
    headerBtn.click();
    assert.equal(globalThis.document.body.querySelector('[data-snaps-window]'), null, 'album closed');
    assert.equal(queries.filter((q) => q[0] === 'openCameraMode').length, 1);

    // Reopen and click empty-state Camera Mode button
    globalThis.document.getElementById('snaps-btn').click();
    await flush();
    const win2 = globalThis.document.body.querySelector('[data-snaps-window]');
    const emptyBtn = win2.querySelector('[data-snaps-empty-camera]');
    assert.ok(emptyBtn, 'empty-state Camera Mode button present');
    emptyBtn.click();
    assert.equal(globalThis.document.body.querySelector('[data-snaps-window]'), null, 'album closed');
    assert.equal(queries.filter((q) => q[0] === 'openCameraMode').length, 2);
  });

  it('has no em-dashes in any camera or snaps UI copy', () => {
    for (const bag of [SNAP_COPY, CAMERA_PHONE_COPY, CAMERA_REFUSED, CAMERA_SNAP_COPY]) {
      for (const [k, v] of Object.entries(bag)) {
        if (typeof v === 'string') {
          assert.doesNotMatch(v, /[\u2014\u2013]/, `no em/en-dash in ${k}: ${v}`);
        }
      }
    }
  });
});
