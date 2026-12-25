/**
 * An iPad's game reloaded by itself (Austin 2026-12-24): a tablet drew as a computer does, with up to 599 MB of
 * textures at 1080x810. Now js/device-rules.js says what each device gets and a tablet keeps a phone's memory;
 * its Settings choices win; its fingers pinch the street; and a report says whether the page before stopped
 * without closing (js/page-life.js).
 * Run: node --test tests/tablet-rules.test.js
 */
import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { DEVICE_RULES, MAX_RENDER_RESOLUTION, TABLET_RENDER_RESOLUTION, deviceKind, rulesFor } from '../public/js/device-rules.js?v=825712a6';
import { resolutionCap } from '../public/js/render-density.js?v=4f1e6e0a';
import { liteGraphicsHints, liteMemory } from '../public/js/lite-memory.js?v=5d26e8bc';
import { remoteIdleCap } from '../public/js/remote-idles.js?v=85d0365f';
import { isTouchDevice } from '../public/js/touch-controls.js?v=f92dbb0c';
import { PAGE_LIFE_KEY, endedUnclosed, lifeSpan, pageLifeLine, startPageLife } from '../public/js/page-life.js?v=628cc44f';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');
const read = (p) => readFileSync(join(root, p), 'utf8');

describe('what each device gets (pure)', () => {
  it('a tablet keeps a phone\'s memory; anything the gate did not name is a computer', () => {
    const { kind, resolution, ...tablet } = DEVICE_RULES.tablet;
    const { kind: k, resolution: r, ...phone } = DEVICE_RULES.phone;
    assert.deepEqual(tablet, phone);
    assert.equal(resolution, TABLET_RENDER_RESOLUTION);
    assert.equal(r, 1);
    for (const d of [undefined, null, '', 'computer', 'toaster']) assert.equal(rulesFor(d), DEVICE_RULES.computer);
    assert.deepEqual([deviceKind({ GRODDLE_DEVICE: 'tablet' }), deviceKind(null)], ['tablet', 'computer']);
    assert.deepEqual(['phone', 'tablet', 'computer'].map((d) => isTouchDevice({ GRODDLE_DEVICE: d })), [true, true, false]);
  });

  it('phones and computers get what they had', () => {
    assert.deepEqual(DEVICE_RULES.phone, { kind: 'phone', resolution: 1, lite: true, warmMaps: false, remoteIdles: 1, guardUploads: true });
    assert.deepEqual(DEVICE_RULES.computer, { kind: 'computer', resolution: 4, lite: false, warmMaps: true, remoteIdles: 3, guardUploads: false });
  });

  it('the player\'s Lite graphics choice wins: Off gives a tablet its sharp street back, a phone stays at 1', () => {
    const cap = (device, lite, more = {}) => resolutionCap({ device, lite, ...more });
    assert.deepEqual(['auto', 'on', 'off'].map((l) => cap('tablet', l)), [TABLET_RENDER_RESOLUTION, TABLET_RENDER_RESOLUTION, MAX_RENDER_RESOLUTION]);
    assert.equal(cap('phone', 'off'), 1);
    assert.equal(cap('computer', 'on'), MAX_RENDER_RESOLUTION);
    assert.equal(cap('tablet', 'off', { safe: true }), 1, 'Safe graphics still holds it');
    assert.equal(cap('tablet', 'auto', { density: '2' }), 2);
    const on = (pref) => liteMemory({ phone: DEVICE_RULES.tablet.lite, pref });
    assert.deepEqual([on('auto'), on('on'), on('off')], [true, true, false]);
  });

  it('one other look idles on a tablet', () => {
    assert.equal(remoteIdleCap({ device: 'tablet', deviceMemory: null }), 1);
  });

  it('Settings says what Auto does, and what Off does on a tablet', () => {
    for (const kind of ['phone', 'computer']) {
      const h = liteGraphicsHints(kind);
      assert.match(h.long, /Auto: on for phones and tablets\.$/);
      assert.match(h.short, /Auto: on for phones and tablets\./);
    }
    const t = liteGraphicsHints('tablet');
    assert.match(t.long, /On a tablet, Off also draws the street sharper once you reload\./);
    for (const s of [t.short, liteGraphicsHints().short]) assert.ok(s.length <= 60, `one short line: ${s}`);
    for (const s of [t.long, t.short]) assert.doesNotMatch(s, /[—–]/);
  });

  it('game.js reads them', () => {
    const game = read('public/game.js');
    assert.match(game, /const DEVICE = deviceRules\(window\);/);
    assert.match(game, /keep: TOUCH_PHONE \|\| LITE_MEMORY \? 0 : MUSIC_KEEP_MAX/, 'lite keeps no played tracks, on a tablet too');
    assert.match(read('public/js/features/realtime-feature.js'), /remoteIdleCap\(\{ device: globalThis\.GRODDLE_DEVICE,/);
    assert.match(read('public/js/features/bug-report-feature.js'), /engine\?\.pageLine\?\.\(\)/);
  });
});

/** A window with the events, storage and channels page-life.js uses; windows given one `bus` hear each other. */
function fakeWindow({ store = new Map(), device = 'tablet', bus = [] } = {}) {
  const win = Object.assign(new EventTarget(), {
    GRODDLE_DEVICE: device,
    document: Object.assign(new EventTarget(), { visibilityState: 'visible' }),
    sessionStorage: { getItem: (k) => store.get(k) ?? null, setItem: (k, v) => store.set(k, v) },
    beat: null,
    setInterval(fn) { win.beat = fn; return 1; },
    clearInterval() { win.beat = null; },
    BroadcastChannel: class {
      constructor() { bus.push(this); }
      postMessage(data) { for (const c of [...bus]) if (c !== this) c.onmessage?.({ data }); }
      close() { bus.splice(bus.indexOf(this), 1); }
    },
    show(state) { win.document.visibilityState = state; win.document.dispatchEvent(new Event('visibilitychange')); },
    leave() { win.dispatchEvent(new Event('pagehide')); win.show('hidden'); },
  });
  return win;
}

describe('how the page before ended', () => {
  let clock = 0;
  const now = () => clock;
  const start = (win) => startPageLife({ win, now });
  /** A tab: a page that runs `ms`, `how` ends it, and the next page's line. */
  const after = (ms, how) => {
    const store = new Map();
    clock = 1_000_000;
    const win = fakeWindow({ store });
    start(win);
    clock += ms;
    how(win);
    clock += 3000;
    const next = start(fakeWindow({ store }));
    clock += 90_000;
    return next.line({ lite: true, choice: 'auto' });
  };

  it('a tab\'s first page, a page that closed and one that just stopped', () => {
    clock = 1000;
    assert.equal(start(fakeWindow()).line(), 'tablet, open 0s, first page in this tab');
    assert.equal(after(480_000, (w) => w.leave()), 'tablet, lite on (auto), open 2m, page before closed', 'the page turns hidden after its pagehide');
    assert.equal(after(480_000, (w) => w.beat()), 'tablet, lite on (auto), open 2m, page before stopped in front after 8m (1 in this tab)');
    assert.equal(after(480_000, (w) => w.show('hidden')), 'tablet, lite on (auto), open 2m, page before stopped in the background after 8m');
  });

  it('counts the pages that stopped in front, over closed ones between', () => {
    const store = new Map();
    clock = 5000;
    for (const how of ['stop', 'close', 'stop']) {
      const w = fakeWindow({ store });
      start(w);
      if (how === 'close') w.leave();
    }
    assert.match(start(fakeWindow({ store })).line(), /stopped in front after 0s \(2 in this tab\)$/);
  });

  it('a page the back button brings back is open again', () => {
    const line = after(60_000, (w) => {
      w.leave();
      w.document.visibilityState = 'visible';
      w.dispatchEvent(new Event('pageshow'));
      w.beat();
    });
    assert.match(line, /stopped in front/);
  });

  it('a duplicated tab copies a page that still runs: nothing was lost', () => {
    const bus = [];
    const store = new Map();
    clock = 5000;
    const first = fakeWindow({ store, bus });
    start(first);
    const copy = start(fakeWindow({ store: new Map(store), bus }));
    assert.equal(copy.line(), 'tablet, open 0s, first page in this tab');
    first.leave();
    assert.equal(bus.length, 1, 'a page put away holds no channel');
  });

  it('without storage it says nothing about the page before, and junk in it is no page', () => {
    const win = fakeWindow();
    win.sessionStorage = { getItem() { throw new Error('no'); }, setItem() { throw new Error('no'); } };
    assert.equal(startPageLife({ win, now }).line(), 'tablet, open 0s');
    assert.match(start(fakeWindow({ store: new Map([[PAGE_LIFE_KEY, '7']]) })).line(), /open 0s, first page in this tab$/);
    assert.equal(endedUnclosed({ closed: false }), null);
  });

  it('is one short line', () => {
    assert.deepEqual([lifeSpan(40_000), lifeSpan(720_000), lifeSpan(11_100_000)], ['40s', '12m', '3h 5m']);
    const longest = pageLifeLine({ device: 'computer', lite: false, choice: 'auto', openMs: 9e7, before: { front: false, ms: 9e7 }, lost: 12 });
    assert.ok(longest.length <= 140, `${longest.length}: ${longest}`);
  });
});

let playwright = null;
try { playwright = await import('playwright'); } catch { /* no Playwright */ }

describe('an iPad at 1080x810 in Chrome', { skip: !playwright && 'no playwright' }, () => {
  const WAIT = 30 * 60_000;
  it('draws at 1 with lite on, a pinch moves the zoom, and Off is sharp again after a reload', { timeout: WAIT + 120_000 }, async () => {
    const { openBrowser } = await import('../tools/qa/browser.mjs');
    const { startServer } = await import('../tools/qa/serve.mjs');
    const server = await startServer({ root: join(root, 'public'), port: 0 });
    const { browser, close } = await openBrowser({ label: 'tablet rules', waitMs: WAIT });
    const kill = setTimeout(() => close(), 90_000);
    try {
      const ctx = await browser.newContext({
        viewport: { width: 1080, height: 810 }, screen: { width: 810, height: 1080 }, deviceScaleFactor: 2, hasTouch: true,
        userAgent: 'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/18.7 Safari/605.1.15',
      });
      await ctx.addInitScript(() => {
        Object.defineProperty(Navigator.prototype, 'maxTouchPoints', { get: () => 5 });
        try { localStorage.setItem('groddle-play-device', 'full'); } catch { /* blocked */ }
      });
      const page = await ctx.newPage();
      const errors = [];
      page.on('pageerror', (e) => errors.push(e.message));
      const open = async (more = '') => {
        await page.goto(`http://127.0.0.1:${server.port}/play/?autostart=1&questoffer=off&qurazy=off&hstip=0&weather=off&companions=0&memqa=1&streetdemo=GLI32J0SVTD114U${more}`);
        await page.waitForFunction(() => document.querySelector('#game-root > canvas')?.dataset.liteMemory && !document.body.classList.contains('is-booting'), null, { timeout: 40_000 });
        await page.waitForTimeout(1500);
      };
      const data = () => page.evaluate(() => ({ ...document.querySelector('#game-root > canvas').dataset }));
      const life = () => page.evaluate((k) => JSON.parse(sessionStorage.getItem(k)), PAGE_LIFE_KEY);
      await open('&fresh=1&resetgame=1');
      const width = () => page.evaluate(() => document.querySelector('#game-root > canvas').width);
      assert.equal((await data()).liteMemory, '1');
      assert.ok(await width() <= 1080, `one backing px per view px: ${await width()}`);
      const cdp = await ctx.newCDPSession(page);
      const touch = (type, ...xs) => cdp.send('Input.dispatchTouchEvent', { type, touchPoints: xs.map((x, id) => ({ x, y: 300, id })) });
      await touch('touchStart', 300);
      await touch('touchStart', 300, 700);
      for (let i = 1; i <= 8; i += 1) await touch('touchMove', 300 + i * 10, 700 - i * 10);
      await touch('touchEnd');
      await page.waitForTimeout(400);
      assert.equal((await data()).worldZoom, '0', 'fingers together: Wide');
      assert.equal(await page.evaluate(() => document.getElementById('verb-menu')?.hidden !== false), true, 'a pinch opens no menu');
      await page.evaluate(() => localStorage.setItem('groddle.liteGraphics', 'off'));
      await open();
      assert.equal((await data()).liteMemory, '0');
      assert.ok(await width() >= 2000, `the screen's own density: ${await width()}`);
      assert.equal((await life()).lost, 0, 'a reload is a page that closed');
      assert.deepEqual(errors, []);
    } finally {
      clearTimeout(kill);
      await close();
      await server.stop();
    }
  });
});
