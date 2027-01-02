/**
 * #2242: Cloud Level tutorial "Click to pull the chain! (or press Enter)" prompt
 * floating over Character Builder (#avatar-panel) and stealing Enter / taps.
 *
 * Verifies:
 *  1. CSS in newxp-feature.js hides .nx-instr and .nx-pill whenever #avatar-panel,
 *     .glitch-modal, .settings-shade, or #bug-report-panel is open (:not([hidden])),
 *     without hiding .nx-bubble or matching #map-panel.
 *  2. cloudsModalOpen / cloudsBlocked detect #avatar-panel, #bug-report-panel,
 *     .glitch-modal, .settings-shade, and engine.startHeld(), while ignoring #map-panel.
 *  3. runClouds holds before starting the hint timer, showing LINES.pullChain, or
 *     attaching listeners while afterStart / startHeld / #avatar-panel is active, and
 *     onKey / onPoke ignore Enter and pointerdown whenever a blocking modal is open.
 *
 * Run: node --test tests/newxp-builder-overlap-2242.test.js
 */
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { describe, it } from 'node:test';
import { fileURLToPath } from 'node:url';
import { __newxpTest, newxpFeature } from '../public/js/features/newxp-feature.js?v=dbc2f8db';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');
const featureSrc = readFileSync(join(root, 'public/js/features/newxp-feature.js'), 'utf8');

function extractCss(src) {
  const m = src.match(/const CSS = `([\s\S]*?)`;/);
  assert.ok(m, 'CSS template literal found in newxp-feature.js');
  return m[1];
}

function makeFakeElement(tag = 'div', attrs = {}) {
  const listeners = new Map();
  const classes = new Set();
  const el = {
    tagName: String(tag).toUpperCase(),
    id: attrs.id || '',
    hidden: Boolean(attrs.hidden),
    style: {},
    dataset: {},
    children: [],
    offsetWidth: 200,
    offsetHeight: 36,
    innerHTML: '',
    textContent: '',
    setAttribute(k, v) {
      if (k === 'id') this.id = String(v);
      else if (k === 'hidden') this.hidden = true;
      else if (k === 'class') {
        classes.clear();
        for (const c of String(v).split(/\s+/).filter(Boolean)) classes.add(c);
      }
    },
    getAttribute(k) {
      if (k === 'id') return this.id;
      if (k === 'class') return [...classes].join(' ');
      return null;
    },
    classList: {
      add: (...cs) => cs.forEach((c) => classes.add(c)),
      remove: (...cs) => cs.forEach((c) => classes.delete(c)),
      toggle: (c, force) => {
        const on = force === undefined ? !classes.has(c) : Boolean(force);
        if (on) classes.add(c); else classes.delete(c);
        return on;
      },
      contains: (c) => classes.has(c),
    },
    appendChild(child) {
      this.children.push(child);
      return child;
    },
    querySelector(sel) {
      if (sel === '[data-nx-skip]') return makeFakeElement('button');
      return null;
    },
    addEventListener(type, fn) {
      if (!listeners.has(type)) listeners.set(type, new Set());
      listeners.get(type).add(fn);
    },
    removeEventListener(type, fn) {
      listeners.get(type)?.delete(fn);
    },
    getBoundingClientRect() {
      return { left: 0, top: 0, width: 960, height: 540, right: 960, bottom: 540 };
    },
    getContext() {
      return {
        createLinearGradient: () => ({ addColorStop() {} }),
        fillRect() {},
      };
    },
  };
  return el;
}

function makeFakeEnv() {
  const byId = new Map();
  const openSelectors = new Set();
  const winListeners = new Map();
  const head = makeFakeElement('head');
  const body = makeFakeElement('body');

  const panels = {
    'avatar-panel': makeFakeElement('div', { id: 'avatar-panel', hidden: true }),
    'bug-report-panel': makeFakeElement('div', { id: 'bug-report-panel', hidden: true }),
    'map-panel': makeFakeElement('div', { id: 'map-panel', hidden: true }),
  };
  for (const [id, node] of Object.entries(panels)) byId.set(id, node);

  const document = {
    head,
    body,
    createElement(tag) {
      const node = makeFakeElement(tag);
      const origSetAttr = node.setAttribute.bind(node);
      node.setAttribute = (k, v) => {
        origSetAttr(k, v);
        if (k === 'id') byId.set(String(v), node);
      };
      return node;
    },
    getElementById(id) {
      return byId.get(id) || null;
    },
    querySelector(sel) {
      if (sel === '#game-root canvas' || sel === 'canvas') return null;
      if (sel === '#hud-stats') return null;
      if (sel.includes('#avatar-panel:not([hidden])') && !panels['avatar-panel'].hidden) return panels['avatar-panel'];
      if (sel.includes('#bug-report-panel:not([hidden])') && !panels['bug-report-panel'].hidden) return panels['bug-report-panel'];
      for (const s of openSelectors) {
        if (sel.includes(s)) return makeFakeElement('div');
      }
      return null;
    },
  };

  const window = {
    innerWidth: 1152,
    innerHeight: 547,
    matchMedia: () => ({ matches: false }),
    addEventListener(type, fn, capture) {
      const key = `${type}:${Boolean(capture)}`;
      if (!winListeners.has(key)) winListeners.set(key, new Set());
      winListeners.get(key).add(fn);
    },
    removeEventListener(type, fn, capture) {
      winListeners.get(`${type}:${Boolean(capture)}`)?.delete(fn);
    },
    dispatch(type, event = {}, capture = true) {
      const key = `${type}:${Boolean(capture)}`;
      for (const fn of [...(winListeners.get(key) || [])]) fn(event);
    },
    listenerCount(type, capture = true) {
      return winListeners.get(`${type}:${Boolean(capture)}`)?.size || 0;
    },
  };

  return { document, window, panels, openSelectors, byId };
}

function makeFakePixi() {
  class Container {
    constructor() {
      this.children = [];
      this.scale = { x: 1, y: 1, set(x, y = x) { this.x = x; this.y = y; } };
      this.anchor = { x: 0, y: 0, set(x, y = x) { this.x = x; this.y = y; } };
      this.alpha = 1;
      this.visible = true;
      this.x = 0;
      this.y = 0;
      this.rotation = 0;
      this.destroyed = false;
      this.eventMode = 'auto';
      this.cursor = 'auto';
      this._events = new Map();
    }
    addChild(...kids) { this.children.push(...kids); return kids[0]; }
    on(ev, fn) { this._events.set(ev, fn); }
    destroy() { this.destroyed = true; }
  }
  class Sprite extends Container {
    constructor(tex) {
      super();
      this.texture = tex || { width: 64, height: 64, source: {} };
    }
  }
  class AnimatedSprite extends Sprite {
    constructor(frames = []) {
      super(frames[0]);
      this.textures = frames;
      this.loop = true;
      this.playing = false;
    }
    play() { this.playing = true; }
    gotoAndPlay() { this.playing = true; }
  }
  class Graphics extends Container {
    rect() { return this; }
    circle() { return this; }
    fill() { return this; }
  }
  class Rectangle {
    constructor(x, y, width, height) { this.x = x; this.y = y; this.width = width; this.height = height; }
  }
  class BlurFilter {
    constructor(opts = {}) { Object.assign(this, opts); }
  }
  class TextureSource {
    constructor(opts = {}) {
      this.resource = opts.resource || null;
      this.width = opts.width || 64;
      this.height = opts.height || 64;
      this.destroyed = false;
    }
    update() {}
    destroy() { this.destroyed = true; }
  }
  class ImageSource extends TextureSource {}
  class Texture {
    constructor(opts = {}) {
      this.source = opts.source || new TextureSource();
      this.width = this.source.width || 64;
      this.height = this.source.height || 64;
      this.frame = opts.frame || new Rectangle(0, 0, this.width, this.height);
      this.destroyed = false;
    }
    destroy() { this.destroyed = true; }
    static from() { return new Texture(); }
  }
  Texture.EMPTY = new Texture();
  return { Container, Sprite, AnimatedSprite, Graphics, Rectangle, BlurFilter, Texture, TextureSource, ImageSource };
}

class FakeImage {
  constructor() {
    this.complete = false;
    this.naturalWidth = 64;
    this.naturalHeight = 64;
    this._src = '';
  }
  set src(v) { this._src = v; }
  get src() { return this._src; }
  addEventListener() {}
  removeEventListener() {}
}

const wait = (ms) => new Promise((r) => setTimeout(r, ms));

describe('#2242 CSS stacking rule hides .nx-instr and .nx-pill over modals', () => {
  it('hides .nx-instr and .nx-pill whenever #avatar-panel, .glitch-modal, .settings-shade, or #bug-report-panel is open', () => {
    const css = extractCss(featureSrc);
    const rule = css.match(/^body:has\((.+)\)\s+([^{]+)\{([^}]+)\}$/m);
    const modalLine = css.split('\n').find((line) => line.startsWith('body:has(') && line.includes('#avatar-panel'));
    assert.ok(modalLine, 'modal-hide CSS rule exists beside the .nx-card rule');
    const parsed = modalLine.match(/^body:has\((.+)\)\s+([^{]+)\{([^}]+)\}$/);
    assert.ok(parsed && rule, 'modal-hide CSS rule parses cleanly');
    const [, hasList, target, decls] = parsed;
    for (const sel of ['#avatar-panel:not([hidden])', '.glitch-modal:not([hidden])', '.settings-shade:not([hidden])', '#bug-report-panel:not([hidden])']) {
      assert.ok(hasList.includes(sel), `body:has(...) includes ${sel}`);
    }
    assert.ok(target.includes('.nx-instr'), 'rule hides .nx-instr');
    assert.ok(target.includes('.nx-pill'), 'rule hides .nx-pill');
    assert.match(decls, /visibility\s*:\s*hidden/);
    assert.ok(!target.includes('.nx-bubble'), 'does not hide .nx-bubble');
    assert.ok(!hasList.includes('#map-panel'), 'does not match #map-panel');
  });
});

describe('#2242 cloudsModalOpen and cloudsBlocked helpers', () => {
  it('detect #avatar-panel, #bug-report-panel, .glitch-modal, .settings-shade, and engine.startHeld() while ignoring #map-panel', () => {
    const origDoc = globalThis.document;
    const env = makeFakeEnv();
    globalThis.document = env.document;
    try {
      assert.equal(__newxpTest.cloudsModalOpen(), false);
      assert.equal(__newxpTest.cloudsBlocked({ startHeld: () => false }), false);

      // #map-panel open must NOT block Cloud Level / modal gate
      env.panels['map-panel'].hidden = false;
      assert.equal(__newxpTest.cloudsModalOpen(), false);
      env.panels['map-panel'].hidden = true;

      // #avatar-panel open
      env.panels['avatar-panel'].hidden = false;
      assert.equal(__newxpTest.cloudsModalOpen(), true);
      assert.equal(__newxpTest.cloudsBlocked({ startHeld: () => false }), true);
      env.panels['avatar-panel'].hidden = true;

      // #bug-report-panel open
      env.panels['bug-report-panel'].hidden = false;
      assert.equal(__newxpTest.cloudsModalOpen(), true);
      env.panels['bug-report-panel'].hidden = true;

      // .glitch-modal open
      env.openSelectors.add('.glitch-modal:not([hidden])');
      assert.equal(__newxpTest.cloudsModalOpen(), true);
      env.openSelectors.clear();

      // .settings-shade open
      env.openSelectors.add('.settings-shade:not([hidden])');
      assert.equal(__newxpTest.cloudsModalOpen(), true);
      env.openSelectors.clear();

      // engine.startHeld() alone
      assert.equal(__newxpTest.cloudsModalOpen(), false);
      assert.equal(__newxpTest.cloudsBlocked({ startHeld: () => true }), true);
      assert.equal(__newxpTest.cloudsBlocked({ startHeld: () => false }), false);
    } finally {
      globalThis.document = origDoc;
    }
  });
});

describe('#2242 runClouds holds behind Character Builder and guards onKey/onPoke', () => {
  it('waits for afterStart + #avatar-panel to close before starting hint timer or listeners, and ignores Enter/pointerdown while any modal is open', async () => {
    const origDoc = globalThis.document;
    const origWin = globalThis.window;
    const origPixi = globalThis.PIXI;
    const origImg = globalThis.Image;
    const origSave = __newxpTest.save;
    const env = makeFakeEnv();
    const PIXI = makeFakePixi();
    globalThis.document = env.document;
    globalThis.window = env.window;
    globalThis.PIXI = PIXI;
    globalThis.Image = FakeImage;

    let releaseAfterStart = null;
    const afterStartPromise = new Promise((r) => { releaseAfterStart = r; });
    let held = true;
    const data = {};
    const sounds = [];
    let currentScene = null;

    const engine = {
      PIXI,
      started: false,
      newPlayer: true,
      mode: 'solo',
      platforms: [],
      player: { x: 200, y: 120, vx: 0, vy: 0, onGround: true },
      camera: { x: 0, y: 0, w: 960 },
      param(k) { return k === 'newxp' ? 'clouds' : null; },
      startHeld() { return held; },
      afterStart() { return afterStartPromise; },
      setData(k, v) { data[k] = v; },
      save() {},
      snapCamera() {},
      setCameraLook() {},
      playSound(name) { sounds.push(name); },
      inScene() { return Boolean(currentScene); },
      get streetTsid() { return currentScene?.tsid || ''; },
      get street() { return currentScene; },
      enterScene(spec) {
        currentScene = spec;
        this.platforms = spec.platforms;
      },
      unregister() {},
    };

    try {
      // Simulate "Customize look first": #avatar-panel is open and startHeld/afterStart are pending.
      env.panels['avatar-panel'].hidden = false;
      newxpFeature.init(engine);
      const started = newxpFeature.startScene(engine);
      assert.equal(started, true, 'Cloud Level scene builds synchronously on startScene');

      // Wait a bit while Character Builder is open: runClouds's listeners must NOT be attached
      // (ensureUi adds 1 global bubble-Enter keydown listener, so keydown stays at baseline = 1).
      await wait(120);
      const baseKeyListeners = env.window.listenerCount('keydown', true);
      assert.equal(env.window.listenerCount('pointerdown', true), 0, 'onPoke is not attached while builder holds start');
      assert.equal(baseKeyListeners, 1, 'only ensureUi bubble keydown listener is registered (not runClouds onKey)');
      let initPrevented = false;
      env.window.dispatch('pointerdown', {}, true);
      env.window.dispatch('keydown', {
        key: 'Enter',
        target: null,
        preventDefault() { initPrevented = true; },
        stopImmediatePropagation() {},
      }, true);
      assert.equal(initPrevented, false, 'Enter is not intercepted while builder holds start');
      const instrNode = env.byId.get('newxp-instruction');
      assert.ok(!instrNode || instrNode.hidden, 'chain instruction stays hidden while builder is open');
      assert.notEqual(data.newxpLast, 'chain:pulled');

      // Release afterStart while #avatar-panel is STILL open: runClouds must keep waiting on #avatar-panel!
      engine.started = true;
      releaseAfterStart();
      await wait(120);
      assert.equal(env.window.listenerCount('pointerdown', true), 0, 'still waiting while startHeld() and #avatar-panel are open');
      assert.equal(env.window.listenerCount('keydown', true), baseKeyListeners, 'onKey still not attached while startHeld() and #avatar-panel are open');

      // Clear startHeld() while #avatar-panel is STILL open: must still wait for #avatar-panel!
      held = false;
      await wait(120);
      assert.equal(env.window.listenerCount('pointerdown', true), 0, 'still waiting while #avatar-panel is open');
      assert.equal(env.window.listenerCount('keydown', true), baseKeyListeners, 'onKey still not attached while #avatar-panel is open');

      // Close Character Builder: now runClouds starts hintAt fresh and attaches onKey/onPoke.
      env.panels['avatar-panel'].hidden = true;
      await wait(140);
      assert.equal(env.window.listenerCount('pointerdown', true), 1, 'onPoke attached once builder closes');
      assert.equal(env.window.listenerCount('keydown', true), baseKeyListeners + 1, 'onKey attached once builder closes');
      assert.ok(!env.byId.get('newxp-instruction') || env.byId.get('newxp-instruction').hidden, 'hint timer started fresh after builder closed (not already expired)');

      // Re-open #avatar-panel while listeners are live: Enter and pointerdown MUST be ignored!
      env.panels['avatar-panel'].hidden = false;
      let prevented = false;
      let stopped = false;
      env.window.dispatch('pointerdown', {}, true);
      env.window.dispatch('keydown', {
        key: 'Enter',
        target: null,
        preventDefault() { prevented = true; },
        stopImmediatePropagation() { stopped = true; },
      }, true);
      await wait(120);
      assert.equal(prevented, false, 'onKey does not preventDefault Enter while #avatar-panel is open');
      assert.equal(stopped, false, 'onKey does not stopImmediatePropagation Enter while #avatar-panel is open');
      assert.notEqual(data.newxpLast, 'chain:pulled', 'chain is not pulled behind #avatar-panel');
      assert.ok(!env.byId.get('newxp-instruction') || env.byId.get('newxp-instruction').hidden, 'onPoke inside #avatar-panel does not trigger LINES.pullChain');

      // Same check for .settings-shade and #bug-report-panel
      env.panels['avatar-panel'].hidden = true;
      env.panels['bug-report-panel'].hidden = false;
      env.window.dispatch('keydown', {
        key: 'Enter',
        target: null,
        preventDefault() { prevented = true; },
        stopImmediatePropagation() { stopped = true; },
      }, true);
      assert.equal(prevented, false, 'onKey ignores Enter while #bug-report-panel is open');
      assert.notEqual(data.newxpLast, 'chain:pulled');
      env.panels['bug-report-panel'].hidden = true;

      env.openSelectors.add('.settings-shade:not([hidden])');
      env.window.dispatch('keydown', {
        key: 'Enter',
        target: null,
        preventDefault() { prevented = true; },
        stopImmediatePropagation() { stopped = true; },
      }, true);
      assert.equal(prevented, false, 'onKey ignores Enter while .settings-shade is open');
      assert.notEqual(data.newxpLast, 'chain:pulled');
      env.openSelectors.clear();

      // Now with all modals closed: pointerdown reveals the chain hint immediately!
      env.window.dispatch('pointerdown', {}, true);
      await wait(120);
      const instr = env.byId.get('newxp-instruction');
      assert.ok(instr && !instr.hidden, 'pointerdown with no modal open shows LINES.pullChain');
      assert.match(instr.innerHTML.replace(/<[^>]+>/g, ''), /Click to pull the chain/);

      // Pressing Enter with no modal open pulls the chain and clears the instruction!
      env.window.dispatch('keydown', {
        key: 'Enter',
        target: null,
        preventDefault() { prevented = true; },
        stopImmediatePropagation() { stopped = true; },
      }, true);
      assert.equal(prevented, true, 'Enter prevents default when unblocked');
      assert.equal(stopped, true, 'Enter stops immediate propagation when unblocked');
      assert.equal(data.newxpLast, 'chain:pulled', 'chain pulls cleanly once modals are closed');
      assert.ok(sounds.includes('CHAIN_PULL'), 'CHAIN_PULL sound plays');
      assert.equal(instr.hidden, true, 'instruction clears after pull');
    } finally {
      __newxpTest.teardown(engine);
      __newxpTest.save = origSave;
      globalThis.document = origDoc;
      globalThis.window = origWin;
      globalThis.PIXI = origPixi;
      globalThis.Image = origImg;
    }
  });
});
