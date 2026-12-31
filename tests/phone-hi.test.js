/**
 * Report #1137 (Austin 2026-12-09): a small 44 px icon on phones (Modern phone-layout) that taps
 * open a 4-item fan-out (Hi, Happy, Surprise, Angry), matching the desktop X hub feel, with Hi
 * closest to the thumb. Portrait: above Act/Jump on the right. Landscape: left of Act at the
 * bottom-right. Top-right 4-icon pill stays fixed per Phone Layout C.
 * Run: node --test tests/phone-hi.test.js
 */
import { describe, it, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { mkdirSync, readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import {
  GAP,
  HI_BTN,
  PILL_IDS,
  REGION_NAMES,
  boxesOverlap,
  layoutProblems,
  phoneRegions,
} from '../public/js/ui/phone-layout.js?v=55d887ba';
import {
  PHONE_HI_ACTIONS,
  PHONE_HI_SIZE,
  FAN_ITEM_W,
  FAN_ITEM_H,
  mountPhoneHi,
  phoneHiFanLayout,
} from '../public/js/ui/phone-hi.js?v=8564dce2';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');
const read = (p) => readFileSync(join(root, p), 'utf8');

const PORTRAIT_SIZES = [
  ['360x629', 360, 629, { t: 14 }],
  ['375x667', 375, 667, { t: 14 }],
  ['390x844', 390, 844, { t: 14 }],
  ['402x874', 402, 874, { t: 86, b: 34 }],
];
const LANDSCAPE_SIZES = [
  ['640x360', 640, 360, {}],
  ['667x375', 667, 375, {}],
  ['812x402', 812, 402, { l: 62, r: 62, b: 21 }],
  ['844x390', 844, 390, {}],
  ['874x402', 874, 402, { l: 62, r: 62, b: 21 }],
];

function itemBox(it) {
  return {
    left: it.x - FAN_ITEM_W / 2,
    top: it.y - FAN_ITEM_H / 2,
    right: it.x + FAN_ITEM_W / 2,
    bottom: it.y + FAN_ITEM_H / 2,
  };
}

function makeFakeDoc() {
  const listeners = new Map();
  const add = (map, type, fn) => {
    if (!map.has(type)) map.set(type, []);
    map.get(type).push(fn);
  };
  const remove = (map, type, fn) => {
    const arr = map.get(type);
    if (!arr) return;
    const i = arr.indexOf(fn);
    if (i >= 0) arr.splice(i, 1);
  };
  const fire = (map, event) => {
    for (const fn of [...(map.get(event.type) || [])]) fn(event);
  };
  const makeEl = (tag) => {
    const evs = new Map();
    const attrs = new Map();
    const classes = new Set();
    const styleMap = new Map();
    const el = {
      tagName: tag.toUpperCase(),
      nodeType: 1,
      id: '',
      type: '',
      hidden: false,
      textContent: '',
      children: [],
      parentElement: null,
      dataset: {},
      classList: {
        add: (...cs) => cs.forEach((c) => classes.add(c)),
        remove: (...cs) => cs.forEach((c) => classes.delete(c)),
        toggle: (c, f) => (f === undefined ? (classes.has(c) ? (classes.delete(c), false) : (classes.add(c), true)) : (f ? (classes.add(c), true) : (classes.delete(c), false))),
        contains: (c) => classes.has(c),
      },
      get className() { return [...classes].join(' '); },
      set className(v) {
        classes.clear();
        for (const c of String(v || '').split(/\s+/).filter(Boolean)) classes.add(c);
      },
      style: {
        setProperty: (k, v) => styleMap.set(k, String(v)),
        getPropertyValue: (k) => styleMap.get(k) || '',
        removeProperty: (k) => styleMap.delete(k),
        get left() { return styleMap.get('left') || ''; },
        set left(v) { styleMap.set('left', String(v)); },
        get top() { return styleMap.get('top') || ''; },
        set top(v) { styleMap.set('top', String(v)); },
      },
      setAttribute(k, v) {
        attrs.set(k, String(v));
        if (k.startsWith('data-')) {
          const camel = k.slice(5).replace(/-([a-z])/g, (_, c) => c.toUpperCase());
          this.dataset[camel] = String(v);
        }
      },
      getAttribute(k) { return attrs.has(k) ? attrs.get(k) : null; },
      hasAttribute(k) { return attrs.has(k); },
      removeAttribute(k) { attrs.delete(k); },
      append(...nodes) {
        for (const n of nodes) {
          if (!n) continue;
          n.parentElement = this;
          this.children.push(n);
        }
      },
      appendChild(n) { this.append(n); return n; },
      remove() {
        if (!this.parentElement) return;
        const i = this.parentElement.children.indexOf(this);
        if (i >= 0) this.parentElement.children.splice(i, 1);
        this.parentElement = null;
      },
      contains(node) {
        for (let cur = node; cur; cur = cur.parentElement) if (cur === this) return true;
        return false;
      },
      closest(sel) {
        for (let cur = this; cur; cur = cur.parentElement) {
          if (sel === '[data-say-hi]' && cur.hasAttribute('data-say-hi')) return cur;
          if (sel.startsWith('.') && cur.classList.contains(sel.slice(1))) return cur;
          if (sel.startsWith('#') && cur.id === sel.slice(1)) return cur;
        }
        return null;
      },
      querySelectorAll(sel) {
        const out = [];
        const walk = (n) => {
          for (const c of n.children || []) {
            if (sel === '[data-phone-hi-action]' && c.hasAttribute('data-phone-hi-action')) out.push(c);
            else if (sel === 'button' && c.tagName === 'BUTTON') out.push(c);
            walk(c);
          }
        };
        walk(this);
        return out;
      },
      querySelector(sel) { return this.querySelectorAll(sel)[0] || null; },
      getBoundingClientRect() { return this._rect || { left: 0, top: 0, right: 390, bottom: 844, width: 390, height: 844 }; },
      addEventListener(type, fn) { add(evs, type, fn); },
      removeEventListener(type, fn) { remove(evs, type, fn); },
      dispatchEvent(event) {
        event.target = event.target || this;
        let stopped = false;
        event.stopPropagation = () => { stopped = true; };
        event.preventDefault = () => { event.defaultPrevented = true; };
        for (let cur = this; cur && !stopped; cur = cur.parentElement) {
          fire(cur._evs, event);
        }
        if (!stopped) fire(listeners, event);
        return !event.defaultPrevented;
      },
      click() { return this.dispatchEvent({ type: 'click', bubbles: true }); },
      focus() { doc.activeElement = this; },
      _evs: evs,
    };
    return el;
  };
  const winListeners = new Map();
  const win = {
    innerWidth: 390,
    innerHeight: 844,
    addEventListener: (t, fn) => add(winListeners, t, fn),
    removeEventListener: (t, fn) => remove(winListeners, t, fn),
    dispatchEvent: (e) => fire(winListeners, e),
    matchMedia: () => ({ matches: false }),
  };
  const doc = {
    documentElement: makeEl('html'),
    body: makeEl('body'),
    defaultView: win,
    activeElement: null,
    createElement: makeEl,
    getElementById: () => null,
    addEventListener: (t, fn) => add(listeners, t, fn),
    removeEventListener: (t, fn) => remove(listeners, t, fn),
    dispatchEvent: (e) => {
      let stopped = false;
      e.stopPropagation = () => { stopped = true; };
      e.preventDefault = () => { e.defaultPrevented = true; };
      fire(listeners, e);
      return !stopped;
    },
  };
  return { doc, win, makeEl };
}

describe('#1137: phoneRegions places the 44 px Hi button cleanly (portrait + landscape)', () => {
  it('HI_BTN is 44 px and hi is a named region', () => {
    assert.equal(HI_BTN, 44);
    assert.equal(PHONE_HI_SIZE, 44);
    assert.ok(REGION_NAMES.includes('hi'));
  });

  it('portrait: above Jump/Act on the right, zero overlaps with every region including pinned quest, buffs, homes and notices', () => {
    for (const [name, width, height, safe] of PORTRAIT_SIZES) {
      const pack = { left: width / 2 - 140, right: width / 2 + 140, top: height - (safe.b || 0) - 64, bottom: height - (safe.b || 0) - 8 };
      const r = phoneRegions({ width, height, safe, pack, caption: { w: 220, h: 26 }, pin: { w: 180, h: 50 }, buffs: { w: 120, h: 38 }, homes: { w: 240, h: 26 } });
      assert.ok(r.hi, `${name}: hi region present`);
      assert.equal(r.hi.right - r.hi.left, 44, `${name}: 44 px wide`);
      assert.equal(r.hi.bottom - r.hi.top, 44, `${name}: 44 px tall`);
      assert.ok(r.hi.bottom < r.jump.top, `${name}: above Jump`);
      assert.equal(r.hi.right, r.jump.right, `${name}: right-aligned with Jump`);
      assert.ok(r.hi.left > r.act.right, `${name}: clear right of Act`);
      assert.ok(r.notices.bottom <= r.hi.top - GAP, `${name}: notices stay above Hi`);
      assert.deepEqual(layoutProblems(r, { width, height }), [], `${name}: zero layout problems`);
    }
  });

  it('landscape: left of Act at bottom-right, zero overlaps with pinned quest, stick, Act, Jump, pack or notices', () => {
    for (const [name, width, height, safe] of LANDSCAPE_SIZES) {
      const pack = { left: width / 2 - 165, right: width / 2 + 165, top: height - (safe.b || 0) - 64, bottom: height - (safe.b || 0) - 8 };
      const r = phoneRegions({ width, height, safe, pack, caption: { w: 220, h: 26 }, captionUnder: false, pin: { w: 200, h: 50 }, buffs: { w: 120, h: 38 } });
      assert.ok(r.hi, `${name}: hi region present`);
      assert.equal(r.hi.right - r.hi.left, 44, `${name}: 44 px wide`);
      assert.equal(r.hi.bottom - r.hi.top, 44, `${name}: 44 px tall`);
      assert.ok(r.hi.right < r.act.left, `${name}: left of Act`);
      assert.equal(r.hi.bottom, r.stick.bottom, `${name}: aligned to controls baseline`);
      if (r.pin) assert.ok(r.hi.left > r.pin.right, `${name}: clear of pinned quest`);
      assert.deepEqual(layoutProblems(r, { width, height, allow: [['strip', 'caption']] }), [], `${name}: zero layout problems`);
    }
  });

  it('hides cleanly (null) under a sheet (map, half, bag) and while Camera Mode Snap is showing', () => {
    for (const [width, height] of [[390, 844], [844, 390]]) {
      for (const sheet of ['map', 'half', 'bag']) {
        assert.equal(phoneRegions({ width, height, sheet, bagTop: height - 200 }).hi, null, `${width}x${height} ${sheet}`);
      }
      const snap = { left: width - 80, top: height - 260, right: width - 12, bottom: height - 192 };
      assert.equal(phoneRegions({ width, height, snap }).hi, null, `${width}x${height} Camera Mode Snap`);
    }
  });
});

describe('#1137: phoneHiFanLayout pure 4-item arc geometry', () => {
  it('offers Hi, Happy, Surprise, Angry, Away with Hi first (closest to thumb)', () => {
    assert.deepEqual(PHONE_HI_ACTIONS.map((a) => a.id), ['hi', 'happy', 'surprise', 'angry', 'away']);
    assert.deepEqual(PHONE_HI_ACTIONS.map((a) => a.label), ['Hi', 'Happy', 'Surprise', 'Angry', 'Away']);
  });

  it('portrait and landscape: all 5 items stay on screen, never overlap each other or the trigger, and Hi is closest to bottom-right thumb', () => {
    for (const [name, width, height, safe] of [...PORTRAIT_SIZES, ...LANDSCAPE_SIZES]) {
      const r = phoneRegions({ width, height, safe, caption: { w: 200, h: 26 }, captionUnder: height > width });
      const cx = (r.hi.left + r.hi.right) / 2;
      const cy = (r.hi.top + r.hi.bottom) / 2;
      const lay = phoneHiFanLayout({
        cx,
        cy,
        width,
        height,
        upright: r.upright,
        top: r.notices.top,
        bottom: r.pack ? r.pack.top : height - (safe.b || 0),
        safe,
      });
      assert.equal(lay.items.length, 5, `${name}: 5 items`);
      const triggerBox = r.hi;
      const boxes = lay.items.map(itemBox);
      for (let i = 0; i < boxes.length; i++) {
        const b = boxes[i];
        assert.ok(b.left >= (safe.l || 0), `${name} item ${i}: left ${b.left} inside safe.l`);
        assert.ok(b.right <= width - (safe.r || 0), `${name} item ${i}: right ${b.right} inside safe.r`);
        assert.ok(b.top >= 0, `${name} item ${i}: top ${b.top} inside viewport`);
        assert.ok(b.bottom <= height - (safe.b || 0), `${name} item ${i}: bottom ${b.bottom} inside safe.b`);
        assert.equal(boxesOverlap(b, triggerBox), false, `${name} item ${i}: clear of trigger`);
        for (let j = i + 1; j < boxes.length; j++) {
          assert.equal(boxesOverlap(b, boxes[j]), false, `${name}: item ${i} overlaps item ${j}`);
        }
      }
      // Hi (index 0) is closest to the right thumb's bottom-right anchor.
      const distCorner = (it) => Math.hypot(width - it.x, height - it.y);
      const hiDist = distCorner(lay.items[0]);
      for (let i = 1; i < lay.items.length; i++) {
        assert.ok(hiDist < distCorner(lay.items[i]), `${name}: Hi (${Math.round(hiDist)}) closer to thumb than ${lay.items[i].id} (${Math.round(distCorner(lay.items[i]))})`);
      }
    }
  });
});

describe('#1137: mountPhoneHi interaction (open, close, Hi + emote dispatch)', () => {
  it('opens and toggles fan-out, dispatches [data-say-hi] and emotes, closes on action/scrim/Escape', () => {
    const { doc, makeEl } = makeFakeDoc();
    const rootEl = makeEl('div');
    rootEl.id = 'game-root';
    rootEl._rect = { left: 0, top: 0, right: 390, bottom: 844, width: 390, height: 844 };
    const controlsEl = makeEl('div');
    controlsEl.id = 'touch-controls';
    controlsEl.className = 'touch-controls';
    rootEl.append(controlsEl);
    doc.body.append(rootEl);

    let hiClicks = 0;
    doc.addEventListener('click', (e) => {
      if (e.target?.closest?.('[data-say-hi]')) hiClicks += 1;
    });
    const emotes = [];
    const data = {};
    const api = mountPhoneHi(doc, {
      root: rootEl,
      controls: controlsEl,
      onEmote: (kind) => emotes.push(kind),
      setData: (k, v) => { data[k] = v; },
    });
    api.trigger._rect = { left: 334, top: 624, right: 378, bottom: 668, width: 44, height: 44 };

    assert.equal(api.isOpen(), false);
    assert.equal(api.trigger.getAttribute('aria-expanded'), 'false');
    assert.equal(api.fan.hidden, true);
    assert.equal(api.scrim.hidden, true);

    // Tap trigger to open
    api.trigger.click();
    assert.equal(api.isOpen(), true);
    assert.equal(api.trigger.getAttribute('aria-expanded'), 'true');
    assert.equal(api.fan.hidden, false);
    assert.equal(api.scrim.hidden, false);
    assert.equal(controlsEl.classList.contains('is-hi-open'), true);
    assert.equal(data.phoneHiOpen, '1');

    // Tap Hi -> bubbles [data-say-hi] click to document and closes
    const buttons = api.fan.querySelectorAll('[data-phone-hi-action]');
    assert.equal(buttons.length, 5);
    assert.equal(buttons[0].hasAttribute('data-say-hi'), true);
    buttons[0].click();
    assert.equal(hiClicks, 1, 'Hi triggers existing [data-say-hi] document click handler');
    assert.equal(api.isOpen(), false, 'closes after Hi');
    assert.equal(data.phoneHiLast, 'hi');

    // Tap each emote -> dispatches emote and closes
    for (const [idx, kind] of [[1, 'happy'], [2, 'surprise'], [3, 'angry']]) {
      api.trigger.click();
      assert.equal(api.isOpen(), true);
      assert.equal(buttons[idx].getAttribute('data-emote'), kind);
      buttons[idx].click();
      assert.equal(api.isOpen(), false, `closes after ${kind}`);
      assert.equal(data.phoneHiLast, kind);
    }
    assert.deepEqual(emotes, ['happy', 'surprise', 'angry']);

    // Tap trigger twice toggles closed
    api.trigger.click();
    assert.equal(api.isOpen(), true);
    api.trigger.click();
    assert.equal(api.isOpen(), false);

    // Tap scrim outside closes
    api.trigger.click();
    assert.equal(api.isOpen(), true);
    api.scrim.click();
    assert.equal(api.isOpen(), false);

    // Escape key closes
    api.trigger.click();
    assert.equal(api.isOpen(), true);
    doc.dispatchEvent({ type: 'keydown', key: 'Escape' });
    assert.equal(api.isOpen(), false);

    api.destroy();
    assert.equal(controlsEl.children.length, 0);
  });
});

describe('#1137: wiring and fixed pill contract', () => {
  it('top-right pill stays fixed at 4 icons; game.js mounts phoneHi and style.css scopes to phones and tablets (#2136), Modern', () => {
    assert.deepEqual([...PILL_IDS], ['fullscreen-btn', 'bug-btn', 'social-btn', 'more-btn']);
    const game = read('public/game.js');
    const css = read('public/style.css');
    assert.match(game, /mountPhoneHi\(/);
    assert.match(game, /onEmote:\s*\(kind\)\s*=>\s*playEmoteKey\(kind\)/);
    assert.match(css, /:root:is\(\.phone-layout, \.touch-tablet\)\[data-ui="modern"\] #game-root \.touch-hi\b/);
    assert.match(css, /:root:is\(\.phone-layout, \.touch-tablet\)\[data-ui="modern"\] #game-root \.phone-hi-fan\b/);
    assert.ok(!read('public/css/classic.css').includes('touch-hi'));
  });
});

let chromium = null;
try { chromium = (await import('playwright')).chromium; } catch { /* no Playwright */ }

describe('#1137: phone Hi trigger and 4-item fan-out on the real game (Chrome)', { skip: !chromium && 'no playwright' }, () => {
  const LOCK_WAIT_MS = 30 * 60_000;
  const UA = 'Mozilla/5.0 (iPhone; CPU iPhone OS 18_0 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/18.0 Mobile/15E148 Safari/604.1';
  let server = null;
  let chrome = null;
  before(async () => {
    const { openBrowser } = await import('../tools/qa/browser.mjs');
    const { startServer } = await import('../tools/qa/serve.mjs');
    chrome = await openBrowser({ label: 'phone-hi #1137 test', waitMs: LOCK_WAIT_MS });
    server = await startServer({ root: join(root, 'public') });
  }, { timeout: LOCK_WAIT_MS + 60_000 });
  after(async () => {
    await chrome?.close();
    await server?.stop();
  });

  it('portrait 390x844 and landscape 844x390: 44 px icon, zero overlaps, fan-out Hi + emotes, outside/Escape close, hides under sheets/Camera Mode', { timeout: 120_000 }, async () => {
    const shotsDir = process.env.PHONE_HI_SHOTS_DIR || '';
    if (shotsDir) mkdirSync(shotsDir, { recursive: true });
    const base = `http://127.0.0.1:${server.address().port}`;
    const ctx = await chrome.browser.newContext({ viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true, deviceScaleFactor: 1, userAgent: UA });
    await ctx.addInitScript(() => { try { localStorage.setItem('groddle-play-device', 'qa-game'); } catch { /* none */ } });
    const tab = await ctx.newPage();
    const errors = [];
    tab.on('pageerror', (e) => errors.push(e.message));
    await tab.goto(`${base}/play/?autostart=1&questoffer=off&hstip=0&fresh=1&resetgame=1&snapcard=1`);
    await tab.waitForFunction(() => !document.body.classList.contains('is-booting') && document.getElementById('overlay')?.classList.contains('hidden') && document.documentElement.classList.contains('phone-layout'), null, { timeout: 45_000 });
    await tab.evaluate(() => {
      for (const b of document.querySelectorAll('button')) if (b.textContent.trim() === 'Got it' && b.offsetParent) b.click();
      window.groddleQA?.questPins?.pin('animalkinship_pet_piggies');
    });

    const measure = () => tab.evaluate(() => {
      const seen = (el) => el && el.checkVisibility({ visibilityProperty: true, opacityProperty: true }) && el.getBoundingClientRect().width > 0;
      const rect = (el) => {
        const r = el.getBoundingClientRect();
        return { left: r.left, top: r.top, right: r.right, bottom: r.bottom };
      };
      const pieces = {
        stats: document.getElementById('hud-stats'),
        pill: document.querySelector('.top-bar .top-actions'),
        caption: document.getElementById('street-nameplate'),
        notices: document.querySelector('.notify-notices:not(.is-waiting)'),
        pin: document.getElementById('quest-pins'),
        stick: document.querySelector('.touch-stick'),
        act: document.querySelector('.touch-act'),
        jump: document.querySelector('.touch-jump'),
        hi: document.querySelector('.touch-hi'),
        pack: document.getElementById('pack-row'),
      };
      const boxes = {};
      for (const [k, el] of Object.entries(pieces)) if (seen(el) && (k !== 'notices' || el.children.length)) boxes[k] = rect(el);
      const pillShown = [...document.querySelectorAll('.top-bar .top-actions > *, .top-bar .top-actions .more-menu > button')]
        .filter((b) => seen(b) && (b.tagName === 'BUTTON' || b.tagName === 'A'))
        .sort((a, b) => a.getBoundingClientRect().left - b.getBoundingClientRect().left)
        .map((b) => b.id);
      const fanItems = [...document.querySelectorAll('.phone-hi-fan:not([hidden]) .phone-hi-item')]
        .filter(seen)
        .map((b) => ({ id: b.dataset.phoneHiAction, label: b.textContent.trim(), rect: rect(b) }));
      const canvas = document.querySelector('#game-root canvas');
      return {
        boxes,
        pillShown,
        fanItems,
        hiCount: Number(canvas?.dataset.hiCount || 0),
        hiVariant: canvas?.dataset.hiVariant || '',
        emoteKey: canvas?.dataset.emoteKey || '',
        phoneHiOpen: canvas?.dataset.phoneHiOpen || '0',
      };
    });

    const dismissCrab = () => tab.evaluate(() => {
      const no = document.querySelector('#crab-talk:not([hidden]) [data-crab-choice="play-music-no"]');
      if (no) no.click();
    });

    for (const [tag, w, h] of [['portrait', 390, 844], ['landscape', 844, 390]]) {
      await tab.setViewportSize({ width: w, height: h });
      await tab.evaluate(() => dispatchEvent(new Event('resize')));
      await tab.waitForTimeout(500);
      await dismissCrab();

      const closed = await measure();
      assert.ok(closed.boxes.hi, `${tag}: trigger visible`);
      assert.equal(Math.round(closed.boxes.hi.right - closed.boxes.hi.left), 44, `${tag}: 44 px wide`);
      assert.equal(Math.round(closed.boxes.hi.bottom - closed.boxes.hi.top), 44, `${tag}: 44 px tall`);
      assert.equal(closed.pillShown.join(','), 'fullscreen-btn,bug-btn,social-btn,more-btn', `${tag}: 4-icon pill fixed`);
      assert.deepEqual(layoutProblems(closed.boxes, { width: w, height: h }), [], `${tag}: zero overlaps when closed`);
      if (tag === 'portrait') assert.ok(closed.boxes.hi.bottom < closed.boxes.jump.top, 'portrait: above Jump');
      else assert.ok(closed.boxes.hi.right < closed.boxes.act.left, 'landscape: left of Act');
      if (shotsDir) await tab.screenshot({ path: join(shotsDir, `${tag}-closed.png`) });

      // Tap trigger -> fan-out opens
      await dismissCrab();
      await tab.tap('.touch-hi');
      await tab.waitForTimeout(300);
      await dismissCrab();
      const opened = await measure();
      assert.equal(opened.phoneHiOpen, '1', `${tag}: fan-out open`);
      assert.deepEqual(opened.fanItems.map((i) => i.id), ['hi', 'happy', 'surprise', 'angry', 'away'], `${tag}: 4 actions`);
      assert.deepEqual(opened.fanItems.map((i) => i.label), ['Hi', 'Happy', 'Surprise', 'Angry', 'Away'], `${tag}: 4 labels`);
      const fanBoxes = Object.fromEntries([['trigger', opened.boxes.hi], ...opened.fanItems.map((i) => [i.id, i.rect])]);
      assert.deepEqual(layoutProblems(fanBoxes, { width: w, height: h }), [], `${tag}: fan items clear of each other, trigger and screen edges`);
      if (shotsDir) await tab.screenshot({ path: join(shotsDir, `${tag}-open.png`) });

      // Tap Hi in portrait, Happy/Surprise/Angry in landscape (and test Escape + outside tap)
      if (tag === 'portrait') {
        const beforeHi = opened.hiCount;
        await dismissCrab();
        await tab.tap('.phone-hi-item[data-phone-hi-action="hi"]');
        await tab.waitForTimeout(350);
        const afterHi = await measure();
        assert.equal(afterHi.phoneHiOpen, '0', 'portrait: closed after Hi');
        assert.ok(afterHi.hiCount > beforeHi, `portrait: Hi dispatched (count ${beforeHi} -> ${afterHi.hiCount})`);
        assert.ok(afterHi.hiVariant.length > 0, `portrait: Hi rolled variant (${afterHi.hiVariant})`);

        // Test Escape closes
        await dismissCrab();
        await tab.tap('.touch-hi');
        await tab.waitForTimeout(150);
        await tab.keyboard.press('Escape');
        await tab.waitForTimeout(150);
        assert.equal((await measure()).phoneHiOpen, '0', 'Escape closes fan-out');

        // Test scrim tap closes
        await dismissCrab();
        await tab.tap('.touch-hi');
        await tab.waitForTimeout(150);
        await tab.touchscreen.tap(60, 220);
        await tab.waitForTimeout(150);
        assert.equal((await measure()).phoneHiOpen, '0', 'outside tap closes fan-out');
      } else {
        for (const kind of ['happy', 'surprise', 'angry']) {
          await dismissCrab();
          if ((await measure()).phoneHiOpen !== '1') {
            await tab.tap('.touch-hi');
            await tab.waitForTimeout(200);
          }
          await dismissCrab();
          await tab.tap(`.phone-hi-item[data-phone-hi-action="${kind}"]`);
          await tab.waitForTimeout(200);
          const after = await measure();
          assert.equal(after.phoneHiOpen, '0', `landscape: closed after ${kind}`);
          assert.equal(after.emoteKey, kind, `landscape: dispatched ${kind}`);
        }
      }
    }

    // Hides cleanly under full sheet (Menu), Map, open bag tray, and Camera Mode
    await tab.setViewportSize({ width: 390, height: 844 });
    await tab.evaluate(() => dispatchEvent(new Event('resize')));
    await tab.waitForTimeout(300);

    // Open fan-out, then open Menu -> hides trigger & auto-closes fan-out
    await tab.tap('.touch-hi');
    await tab.waitForTimeout(150);
    await tab.tap('#more-btn');
    await tab.waitForTimeout(300);
    let st = await measure();
    assert.equal(st.boxes.hi, undefined, 'hidden under Menu sheet');
    assert.equal(st.phoneHiOpen, '0', 'auto-closed when Menu opens');

    // Open Camera Mode from Menu -> trigger hidden
    await tab.tap('#menu-camera-btn');
    await tab.waitForTimeout(350);
    st = await measure();
    assert.equal(st.boxes.hi, undefined, 'hidden in Camera Mode');
    await tab.tap('.camera-mode-done');
    await tab.waitForTimeout(300);
    st = await measure();
    assert.ok(st.boxes.hi, 'returns after Camera Mode');

    // Open bag tray -> trigger hidden
    await tab.evaluate(() => document.querySelector('#pack-row .pack-bag')?.click());
    await tab.waitForTimeout(300);
    assert.equal((await measure()).boxes.hi, undefined, 'hidden under open bag tray');
    await tab.evaluate(() => document.querySelector('#pack-row .pack-bag')?.click());
    await tab.waitForTimeout(300);

    // Open Map -> trigger hidden
    await tab.evaluate(() => document.getElementById('menu-map-btn')?.click());
    await tab.waitForTimeout(300);
    assert.equal((await measure()).boxes.hi, undefined, 'hidden under Map');
    await tab.evaluate(() => document.getElementById('map-close')?.click());
    await tab.waitForTimeout(200);

    await ctx.close();
    assert.deepEqual(errors, []);
  });
});
