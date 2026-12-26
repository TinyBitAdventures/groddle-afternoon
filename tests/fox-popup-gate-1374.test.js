/**
 * #1374 (R8 — Fox brushing intro popups vanishing & active bait achievement gate):
 * - item-info-window.js: backdrop clicks are armed for ENTER_ARM_MS (300 ms) so a stray click as
 *   a queued discovery card opens does not dismiss it.
 * - enter-primary.js: Spacebar on a focused primary button (e.g. [data-item-info-ok]) respects
 *   ENTER_ARM_MS even when otherChoice() is true because of the × close button, including held
 *   Spacebar repeats while arming.
 * - screen-queue.js: pokeScreenQueue() rechecks held waiters right away once the synchronous turn
 *   finishes, and REMAKE_SCREEN_GATES includes `foxBait`.
 * - foxes-feature.js: hasActiveFoxBait() / foxesFeature.hasActiveFoxBait() reports active bait or
 *   live foxes on the current preserve, and returns false once cleared or off-preserve.
 *
 * Run: node --test tests/fox-popup-gate-1374.test.js
 */
import { describe, it } from 'node:test';
import assert from 'node:assert/strict';

import {
  ENTER_ARM_MS,
  ENTER_ARMED_AT,
  ENTER_CANCEL,
  ENTER_PRIMARY,
  armEnterCard,
  enterPrimaryAction,
  isEnterCardArming,
  otherChoice,
} from '../public/js/ui/enter-primary.js?v=b2611162';
import { createItemInfoWindow } from '../public/js/ui/item-info-window.js?v=a11c1692';
import {
  REMAKE_SCREEN_GATES,
  SCREEN_CLOSED_RETRY_MS,
  pokeScreenQueue,
  screenQueueHold,
  waitForScreenGates,
} from '../public/js/screen-queue.js?v=b4a77e6b';
import { foxesFeature, hasActiveFoxBait } from '../public/js/features/foxes-feature.js?v=0af4c899';
import { FOX_BAIT_ID, FOX_BRUSH_ID } from '../public/js/foxes.js?v=658fe984';

/** Minimal fake DOM node supporting the subset used by enter-primary and item-info-window. */
function makeFakeDom() {
  class FakeEl {
    constructor(tag) {
      this.tagName = tag.toUpperCase();
      this.id = '';
      this.className = '';
      this.hidden = false;
      this.disabled = false;
      this.dataset = {};
      this.attrs = new Map();
      this.children = [];
      this.parentElement = null;
      this.listeners = new Map();
      this.isConnected = false;
      this._html = '';
    }
    set innerHTML(html) {
      this._html = String(html);
      this.children = [];
      // Parse the buttons item-info-window writes so querySelector / closest work cleanly.
      const closeBtn = new FakeEl('button');
      closeBtn.setAttribute('data-item-info-close', '');
      closeBtn.setAttribute(ENTER_CANCEL, '');
      closeBtn.parentElement = this;
      closeBtn.isConnected = this.isConnected;
      const okBtn = new FakeEl('button');
      okBtn.setAttribute('data-item-info-ok', '');
      okBtn.setAttribute(ENTER_PRIMARY, '');
      okBtn.parentElement = this;
      okBtn.isConnected = this.isConnected;
      this.children.push(closeBtn, okBtn);
    }
    get innerHTML() { return this._html; }
    setAttribute(k, v) { this.attrs.set(k, String(v)); }
    getAttribute(k) { return this.attrs.has(k) ? this.attrs.get(k) : null; }
    hasAttribute(k) { return this.attrs.has(k); }
    removeAttribute(k) { this.attrs.delete(k); }
    appendChild(child) {
      child.parentElement = this;
      child.isConnected = true;
      this.children.push(child);
      return child;
    }
    addEventListener(type, fn) {
      if (!this.listeners.has(type)) this.listeners.set(type, []);
      this.listeners.get(type).push(fn);
    }
    removeEventListener(type, fn) {
      const list = this.listeners.get(type);
      if (list) this.listeners.set(type, list.filter((f) => f !== fn));
    }
    dispatch(type, event) {
      for (const fn of [...(this.listeners.get(type) || [])]) fn(event);
    }
    contains(node) {
      let cur = node;
      while (cur) {
        if (cur === this) return true;
        cur = cur.parentElement;
      }
      return false;
    }
    matches(sel) {
      if (sel.includes('button') && this.tagName === 'BUTTON') return true;
      for (const part of sel.split(',').map((s) => s.trim())) {
        if (part.startsWith('[') && part.endsWith(']')) {
          const attr = part.slice(1, -1);
          if (this.hasAttribute(attr)) return true;
        }
        if (part === '[hidden]' && this.hidden) return true;
      }
      return false;
    }
    closest(sel) {
      let cur = this;
      while (cur) {
        if (cur.matches(sel)) return cur;
        cur = cur.parentElement;
      }
      return null;
    }
    querySelector(sel) {
      return this.querySelectorAll(sel)[0] || null;
    }
    querySelectorAll(sel) {
      const out = [];
      const walk = (n) => {
        for (const c of n.children) {
          if (c.matches(sel)) out.push(c);
          walk(c);
        }
      };
      walk(this);
      return out;
    }
    getClientRects() { return this.hidden ? [] : [{ width: 100, height: 40 }]; }
    focus() { doc.activeElement = this; }
  }

  const body = new FakeEl('body');
  body.isConnected = true;
  const doc = {
    body,
    activeElement: body,
    listeners: new Map(),
    createElement: (tag) => new FakeEl(tag),
    addEventListener(type, fn) {
      if (!this.listeners.has(type)) this.listeners.set(type, []);
      this.listeners.get(type).push(fn);
    },
    removeEventListener(type, fn) {
      const list = this.listeners.get(type);
      if (list) this.listeners.set(type, list.filter((f) => f !== fn));
    },
    querySelectorAll(sel) {
      return body.querySelectorAll(sel);
    },
  };
  return { FakeEl, body, doc };
}

describe('#1374 enter-primary: Spacebar on focused primary respects ENTER_ARM_MS despite × close button', () => {
  function makeCard(now) {
    const closeBtn = {
      tagName: 'BUTTON',
      disabled: false,
      attrs: new Map([[ENTER_CANCEL, '']]),
      hasAttribute(k) { return this.attrs.has(k); },
      getAttribute(k) { return this.attrs.get(k) ?? null; },
      closest(s) { return s.includes('button') ? this : null; },
      matches(s) { return s.includes('button'); },
      getClientRects: () => [{ width: 24, height: 24 }],
    };
    const okBtn = {
      tagName: 'BUTTON',
      disabled: false,
      attrs: new Map([[ENTER_PRIMARY, '']]),
      hasAttribute(k) { return this.attrs.has(k); },
      getAttribute(k) { return this.attrs.get(k) ?? null; },
      closest(s) { return s.includes('button') ? this : null; },
      matches(s) { return s.includes('button'); },
      getClientRects: () => [{ width: 80, height: 32 }],
    };
    const card = {
      id: 'item-info',
      hidden: false,
      isConnected: true,
      attrs: new Map(),
      setAttribute(k, v) { this.attrs.set(k, String(v)); },
      getAttribute(k) { return this.attrs.get(k) ?? null; },
      closest: () => null,
      contains: (el) => el === okBtn || el === closeBtn,
      getClientRects: () => [{ width: 540, height: 300 }],
      querySelectorAll(sel) {
        if (sel.includes(ENTER_PRIMARY)) return [okBtn];
        if (sel.includes('button')) return [closeBtn, okBtn];
        return [];
      },
    };
    armEnterCard(card, now);
    const doc = {
      activeElement: okBtn,
      querySelectorAll: () => [card],
    };
    return { card, okBtn, closeBtn, doc };
  }

  it('holds Space on focused [data-item-info-ok] during ENTER_ARM_MS even when × makes otherChoice true', () => {
    const t0 = 10_000;
    const { card, okBtn, closeBtn, doc } = makeCard(t0);
    assert.equal(otherChoice(card, okBtn), true, 'close × makes otherChoice true');
    assert.equal(isEnterCardArming(card, t0), true);
    assert.equal(isEnterCardArming(card, t0 + ENTER_ARM_MS - 1), true);
    assert.equal(isEnterCardArming(card, t0 + ENTER_ARM_MS), false);

    const space = { type: 'keydown', key: ' ', target: okBtn };
    assert.equal(enterPrimaryAction(space, { doc, now: t0 + 50 }), 'held', 'Space on focused OK is held while arming');
    assert.equal(enterPrimaryAction({ ...space, repeat: true }, { doc, now: t0 + 80 }), 'held', 'repeat Space on focused OK is also held while arming');
    assert.equal(enterPrimaryAction({ type: 'keydown', key: 'Enter', target: okBtn }, { doc, now: t0 + 50 }), 'held', 'Enter is held while arming');

    // Also holds Enter/Space on another focused button inside the card (e.g. close ×) while arming.
    doc.activeElement = closeBtn;
    assert.equal(enterPrimaryAction({ type: 'keydown', key: ' ', target: closeBtn }, { doc, now: t0 + 50 }), 'held');

    // After ENTER_ARM_MS: Space on focused OK yields to native button activation (''), Enter presses ('pressed').
    doc.activeElement = okBtn;
    assert.equal(enterPrimaryAction(space, { doc, now: t0 + ENTER_ARM_MS }), '');
    assert.equal(enterPrimaryAction({ type: 'keydown', key: 'Enter', target: okBtn }, { doc, now: t0 + ENTER_ARM_MS }), 'pressed');
    // Unfocused Space still leaves item-info alone (tests/item-info-enter-861.test.js).
    doc.activeElement = null;
    assert.equal(enterPrimaryAction({ type: 'keydown', key: ' ', target: {} }, { doc, now: t0 + ENTER_ARM_MS }), '');
  });
});

describe('#1374 item-info-window: backdrop click armed for ENTER_ARM_MS', () => {
  it('ignores backdrop clicks during ENTER_ARM_MS and closes on backdrop click after ENTER_ARM_MS', () => {
    const { body, doc } = makeFakeDom();
    const prevDoc = globalThis.document;
    const prevRaf = globalThis.requestAnimationFrame;
    const prevNow = Date.now;
    const prevHtmlEl = globalThis.HTMLElement;
    let fakeNow = 50_000;
    globalThis.document = doc;
    globalThis.requestAnimationFrame = (fn) => { fn(); return 1; };
    globalThis.HTMLElement = Object;
    Date.now = () => fakeNow;

    try {
      let closedCount = 0;
      const win = createItemInfoWindow({
        host: () => body,
        label: () => 'Fox Brush',
        card: () => ({ body: 'A brush for foxes.', rows: [], tips: [], warnings: [] }),
        onClose: () => { closedCount += 1; },
      });
      win.openItem('fox_brush', { discovery: { xp: 20 } });
      assert.equal(win.isOpen(), true);

      const root = body.children[0];
      assert.equal(root.getAttribute(ENTER_ARMED_AT), String(fakeNow));

      // Stray backdrop click 40 ms after opening: must NOT dismiss.
      fakeNow += 40;
      root.dispatch('click', { target: root });
      assert.equal(win.isOpen(), true, 'backdrop click inside ENTER_ARM_MS is ignored');
      assert.equal(closedCount, 0);

      // Still inside ENTER_ARM_MS at 299 ms: must NOT dismiss.
      fakeNow = 50_000 + ENTER_ARM_MS - 1;
      root.dispatch('click', { target: root });
      assert.equal(win.isOpen(), true, 'backdrop click at ENTER_ARM_MS - 1 is ignored');

      // At ENTER_ARM_MS (300 ms): backdrop click closes the card cleanly.
      fakeNow = 50_000 + ENTER_ARM_MS;
      root.dispatch('click', { target: root });
      assert.equal(win.isOpen(), false, 'backdrop click at ENTER_ARM_MS closes the window');
      assert.equal(closedCount, 1);
    } finally {
      globalThis.document = prevDoc;
      globalThis.requestAnimationFrame = prevRaf;
      globalThis.HTMLElement = prevHtmlEl;
      Date.now = prevNow;
    }
  });
});

describe('#1374 screen-queue: pokeScreenQueue cancels retry timer and respects post-screen cooldown', () => {
  it('cancels the pending retry timer and does not bypass SCREEN_CLOSED_RETRY_MS', async () => {
    assert.ok(REMAKE_SCREEN_GATES.some(([k, why]) => k === 'foxBait' && why === 'fox bait active'));
    assert.equal(screenQueueHold({ foxBait: true }), 'fox bait active');

    let t = 10_000;
    let nextId = 1;
    const active = new Map();
    const cancelled = [];
    const setTimer = (fn, ms) => {
      const id = nextId++;
      active.set(id, { at: t + ms, fn });
      return id;
    };
    const clearTimer = (id) => {
      if (active.delete(id)) cancelled.push(id);
    };

    // During SCREEN_CLOSED_RETRY_MS breather, pokeScreenQueue does not bypass the 500 ms breather.
    let breatherDone = false;
    waitForScreenGates(() => ({}), {
      closedAt: 9_800,
      now: () => t,
      setTimer,
      clearTimer,
    }).then(() => { breatherDone = true; });
    pokeScreenQueue();
    await Promise.resolve();
    await Promise.resolve();
    assert.equal(breatherDone, false, 'post-screen 500 ms breather is preserved');
    // Finish breather timer.
    t += SCREEN_CLOSED_RETRY_MS;
    for (const [id, entry] of [...active]) {
      active.delete(id);
      entry.fn();
    }
    await Promise.resolve();
    assert.equal(breatherDone, true);

    // Held on a gate: pokeScreenQueue cancels the 1 s timer and resolves on microtask.
    const state = { foxBait: true };
    let huntDone = false;
    waitForScreenGates(() => state, { now: () => t, setTimer, clearTimer }).then(() => { huntDone = true; });
    assert.equal(active.size, 1);
    state.foxBait = false;
    pokeScreenQueue();
    await Promise.resolve();
    await Promise.resolve();
    assert.equal(huntDone, true);
    assert.equal(active.size, 0, 'retry timer was cancelled');
    assert.equal(cancelled.length, 1);
  });
});

describe('#1374 foxes-feature: hasActiveFoxBait reports active bait or foxes on a preserve', () => {
  function fakeEngine() {
    const noop = () => {};
    class FakeSprite {
      constructor() {
        this.anchor = { set: noop };
        this.scale = { set: noop, x: 1 };
        this.destroyed = false;
        this.playing = true;
        this.alpha = 1;
      }
      play() {}
      gotoAndPlay() {}
      destroy() { this.destroyed = true; }
    }
    const layer = { addChild: noop, removeChild: noop };
    return {
      PIXI: { AnimatedSprite: FakeSprite, Texture: { EMPTY: {} } },
      entityLayer: layer,
      fxLayer: layer,
      worldW: 4000,
      groundY: 600,
      platforms: [{ x1: 0, y1: 600, x2: 4000, y2: 600 }],
      player: { x: 1500, y: 600, vx: 0, scale: { x: 1 } },
      pc: { energy: 100, mood: 100, currants: 1000 },
      inv: { [FOX_BAIT_ID]: 3, [FOX_BRUSH_ID]: 1 },
      toolState: {},
      learnedSkills: [],
      unlockedAchievements: [],
      started: true,
      mode: 'solo',
      streetTsid: 'GA53N05IG9S2BLR',
      street: { hubId: '121', signposts: [] },
      params: { foxdemo: 'bait' },
      param(k) { return this.params[k] || ''; },
      transientInstance: () => false,
      busy: () => false,
      shopOpen: () => false,
      questDialogueOpen: () => false,
      register: (t) => t,
      unregister: noop,
      playSound: noop,
      toast: noop,
      pushActivity: noop,
      floatText: noop,
      say: noop,
      refreshPack: noop,
      save: noop,
      setData: noop,
      updateHud: noop,
      achievement: noop,
      grantAchievement: noop,
    };
  }

  it('returns false off-preserve or idle, true when bait is lit or foxes are live, and false after street clear', async () => {
    foxesFeature.onStreetClear();
    assert.equal(hasActiveFoxBait(), false);
    assert.equal(foxesFeature.hasActiveFoxBait(), false);

    // Use a minimal fake preserve via foxdemo=bait (sets up preserve with no baits or foxes yet).
    const engine = fakeEngine();
    const prevFetch = globalThis.fetch;
    const prevPixi = globalThis.PIXI;
    const fakeSource = { width: 1000, height: 1000, destroy() {} };
    const fakePixi = {
      AnimatedSprite: engine.PIXI.AnimatedSprite,
      Texture: Object.assign(function Texture(opts) { this.source = opts?.source || fakeSource; }, { EMPTY: { source: fakeSource } }),
      ImageSource: function ImageSource() { return { width: 1000, height: 1000, destroy() {}, update() {} }; },
      Rectangle: function Rectangle(x, y, w, h) { return { x, y, w, h }; },
      Assets: {
        cache: { has: () => true, get: () => ({ source: fakeSource }) },
      },
    };
    engine.PIXI = fakePixi;
    globalThis.PIXI = fakePixi;
    globalThis.fetch = async () => ({
      ok: true,
      json: async () => ({
        streets: {},
        wildlife: {
          GA53N05IG9S2BLR: { npc_fox_ranger: 1, fox_stop_marker: 4 },
        },
      }),
    });
    try {
      foxesFeature.init(engine);
      foxesFeature.onStreetEnter(engine.street, engine);
      await new Promise((r) => setTimeout(r, 40));

      assert.ok(foxesFeature._state().preserve, 'preserve is active');
      assert.equal(hasActiveFoxBait(), false, 'idle preserve with no baits or foxes is false');
      assert.equal(foxesFeature.hasActiveFoxBait(), false);

      // Stand >= 600 px inside the preserve past the ranger and ignite a Fox Bait.
      const st = foxesFeature._state().preserve;
      engine.player.x = st.rangerX + st.inside * 700;
      const ok = foxesFeature.runPackVerb(FOX_BAIT_ID, 'ignite', engine);
      assert.equal(ok, true);
      assert.equal(hasActiveFoxBait(), true, 'true immediately after igniting bait (pending drop & spawn)');
      assert.equal(foxesFeature.hasActiveFoxBait(), true);

      // Tick past baitDropDelayMs and spawnDelayMs so baits land and fox spawns live on preserve.
      const future = Date.now() + 10_000;
      foxesFeature.onTick(16, future, engine);
      assert.ok(foxesFeature._state().baits > 0, 'baits dropped onto preserve');
      assert.ok(foxesFeature._state().foxes > 0, 'fox spawned onto preserve');
      assert.equal(hasActiveFoxBait(), true, 'true while baits and live fox are on the preserve');

      // Leaving the preserve clears active bait & foxes.
      foxesFeature.onStreetClear(engine);
      assert.equal(hasActiveFoxBait(), false, 'false after leaving the preserve');
      assert.equal(foxesFeature.hasActiveFoxBait(), false);
    } finally {
      globalThis.fetch = prevFetch;
      globalThis.PIXI = prevPixi;
      foxesFeature.onStreetClear(engine);
    }
  });
});
