/**
 * Modern Menu Calendar row + matching two-colour outline icon:
 * - calendarFeature mounts #calendar-btn into #more-list (solo and online)
 * - topbar.js places #calendar-btn in World (Classic) and m-tiles (Modern, beside Feat)
 * - tools/menu-icons/build.mjs generates assets/ui/menu/calendar.svg in the two-colour set
 * - Chrome: desktop and phone Modern Menus show Calendar with its set icon, and clicking it
 *   closes the Menu and opens the Calendar window.
 *
 * Run: node --test tests/calendar-modern-menu.test.js
 */
import assert from 'node:assert/strict';
import { after, before, describe, it } from 'node:test';
import { existsSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import '../tools/qa/playwright-env.mjs';

import { MENU_ROWS, MODERN_MENU_ROWS, menuRowFor, modernMenuRowFor } from '../public/js/ui/topbar.js?v=7278745c';
import { WINDOW_BUTTONS } from '../public/js/window-gate.js?v=a4ba8d6a';
import { CALENDAR_MENU, calendarFeature, closeCalendar } from '../public/js/features/calendar-feature.js?v=314c242c';
import { MENU, SET, check as iconCheck } from '../tools/menu-icons/build.mjs';
import { page as fakePage } from './social-fake-dom.js';

const root = join(import.meta.dirname, '..');
const read = (p) => readFileSync(join(root, p), 'utf8');

describe('Calendar row in the Modern Menu (unit)', () => {
  it('registers #calendar-btn in topbar, window-gate, menu-icons, and style.css', () => {
    assert.equal(CALENDAR_MENU.id, 'calendar-btn');
    assert.equal(CALENDAR_MENU.label, 'Calendar');
    assert.doesNotMatch(CALENDAR_MENU.tip, /[—–]/);
    assert.equal(menuRowFor('calendar-btn').group, 'world');
    assert.equal(MENU_ROWS['calendar-btn'].group, 'world');
    assert.equal(modernMenuRowFor('calendar-btn').section, 'm-tiles');
    assert.equal(MODERN_MENU_ROWS['calendar-btn'].section, 'm-tiles');
    assert.equal(WINDOW_BUTTONS['calendar-btn'], 'calendar');
    assert.ok(SET.calendar, 'calendar icon in menu-icons SET');
    assert.equal(MENU['#calendar-btn'], 'assets/ui/menu/calendar.svg');
    assert.ok(existsSync(join(root, 'public/assets/ui/menu/calendar.svg')));
    assert.deepEqual(iconCheck(), []);
    assert.match(read('public/style.css'), /\[data-ui="modern"\] \.more-list #calendar-btn \{ --menu-icon: url\("assets\/ui\/menu\/calendar\.svg(?:\?v=[0-9a-f]+)?"\); \}/);
  });

  it('calendarFeature.init mounts #calendar-btn into #more-list once and clicking it opens Calendar', () => {
    const saved = { document: globalThis.document, window: globalThis.window };
    try {
      const { doc, game } = fakePage();
      const list = doc.createElement('div');
      list.id = 'more-list';
      game.append(list);
      globalThis.document = doc;
      globalThis.window = { addEventListener() {}, removeEventListener() {} };
      const engine = { mode: 'solo', started: true, quoinState: { collectedToday: 0, dailyLimit: 100 }, setData() {}, param: () => null, pc: {}, query: () => null };
      calendarFeature.init(engine);
      calendarFeature.onStreetEnter({}, engine);
      const btns = list.querySelectorAll('#calendar-btn');
      assert.equal(btns.length, 1, 'mounted once');
      assert.equal(btns[0].textContent, 'Calendar');
      btns[0].click();
      const cal = doc.body.querySelector('.ur-calendar');
      assert.ok(cal && !cal.hidden, 'clicking #calendar-btn opens the Calendar window');
      closeCalendar(engine);
      assert.equal(cal.hidden, true);
    } finally {
      globalThis.document = saved.document;
      globalThis.window = saved.window;
    }
  });
});

let chromium = null;
try {
  ({ chromium } = await import('playwright'));
} catch {
  chromium = null;
}

const PHONE = {
  viewport: { width: 390, height: 844 }, deviceScaleFactor: 2, isMobile: true, hasTouch: true,
  userAgent: 'Mozilla/5.0 (iPhone; CPU iPhone OS 18_0 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/18.0 Mobile/15E148 Safari/604.1',
};

describe('Calendar row in the Modern Menu (Chrome)', { skip: !chromium && 'no playwright' }, () => {
  let server = null;
  let chrome = null;
  let base = '';
  before(async () => {
    const { openBrowser } = await import('../tools/qa/browser.mjs');
    const { startServer } = await import('../tools/qa/serve.mjs');
    server = await startServer({ root: join(root, 'public') });
    base = `http://127.0.0.1:${server.address().port}`;
    chrome = await openBrowser({ label: 'calendar modern menu test', waitMs: 30 * 60_000 });
  }, { timeout: 31 * 60_000 });
  after(async () => {
    await chrome?.close();
    await server?.stop?.();
  });

  const open = async (ctxOpts) => {
    const ctx = await chrome.browser.newContext(ctxOpts);
    await ctx.addInitScript(() => { try { localStorage.setItem('groddle-play-device', 'qa-game'); } catch { /* no storage */ } });
    const page = await ctx.newPage();
    const errors = [];
    page.on('pageerror', (e) => errors.push(e.message));
    await page.goto(`${base}/play/?autostart=1&questoffer=off&hstip=0&fresh=1&resetgame=1&qurazy=off&companions=0&ui=modern`);
    await page.waitForFunction(() => window.groddlePack?.grant && document.getElementById('calendar-btn'), null, { timeout: 60_000 });
    await page.waitForTimeout(1200);
    return { ctx, page, errors };
  };

  it('desktop Modern Menu: shows Calendar with calendar.svg, clicking closes Menu and opens Calendar', { timeout: 150_000 }, async () => {
    const { ctx, page, errors } = await open({ viewport: { width: 1372, height: 801 }, deviceScaleFactor: 2 });
    try {
      await page.locator('#more-btn').click();
      await page.waitForTimeout(300);
      const info = await page.evaluate(() => {
        const b = document.getElementById('calendar-btn');
        const r = b.getBoundingClientRect();
        return {
          visible: r.width > 0 && r.height > 0,
          text: b.textContent.trim(),
          bg: getComputedStyle(b).backgroundImage,
          section: b.closest('.menu-section')?.dataset.menuGroup || '',
        };
      });
      assert.equal(info.visible, true);
      assert.equal(info.text, 'Calendar');
      assert.equal(info.section, 'm-tiles');
      assert.match(info.bg, /\/assets\/ui\/menu\/calendar\.svg(?:\?v=[0-9a-f]+)?"\)$/);
      await page.locator('#calendar-btn').click();
      await page.waitForTimeout(300);
      assert.equal(await page.locator('#more-list').isHidden(), true, 'Menu closes');
      assert.equal(await page.locator('.ur-calendar').isVisible(), true, 'Calendar window opens');
      assert.deepEqual(errors, []);
    } finally {
      await ctx.close();
    }
  });

  it('phone Modern Menu: shows Calendar with calendar.svg and opens Calendar on tap', { timeout: 150_000 }, async () => {
    const { ctx, page, errors } = await open(PHONE);
    try {
      await page.locator('#more-btn').tap();
      await page.waitForTimeout(400);
      const info = await page.evaluate(() => {
        const b = document.getElementById('calendar-btn');
        const r = b.getBoundingClientRect();
        return {
          visible: r.width > 0 && r.height > 0,
          bg: getComputedStyle(b).backgroundImage,
          section: b.closest('.menu-section')?.dataset.menuGroup || '',
        };
      });
      assert.equal(info.visible, true);
      assert.equal(info.section, 'm-tiles');
      assert.match(info.bg, /\/assets\/ui\/menu\/calendar\.svg(?:\?v=[0-9a-f]+)?"\)$/);
      await page.locator('#calendar-btn').tap();
      await page.waitForTimeout(300);
      assert.equal(await page.locator('#more-list').isHidden(), true, 'Menu closes');
      assert.equal(await page.locator('.ur-calendar').isVisible(), true, 'Calendar window opens');
      assert.deepEqual(errors, []);
    } finally {
      await ctx.close();
    }
  });
});
