/**
 * #1786 (an iPad had no way to walk; Austin 2026-12-24): a tablet keeps the computer's screen and gets the
 * phone's stick, Act and Jump over it, with a switch, and a real keyboard's walking key puts them away.
 * #1789: Water all beside Act by a bed with dry plots. #1790: a phone's yard stands clear of the controls.
 * Run: node --test tests/touch-tablet-1786.test.js
 */
import assert from 'node:assert/strict';
import { after as afterAll, before as beforeAll, describe, it } from 'node:test';
import { readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { TABLET_CONTROLS_STORAGE_KEY, createTabletControls, hasTouchControls, touchWords } from '../public/js/touch-controls.js?v=f92dbb0c';
import { bedAtHand } from '../public/js/ui/water-all-button.js?v=c67dafce';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');
const store = (v = null) => ({ v, getItem() { return this.v; }, setItem(k, x) { assert.equal(k, TABLET_CONTROLS_STORAGE_KEY); this.v = x; } });
const key = (code, more = {}) => ({ isTrusted: true, code, target: null, ...more });

describe('#1786: a tablet\'s on-screen controls (pure)', () => {
  it('are on until something says otherwise, and the switch is kept', () => {
    const s = store();
    const c = createTabletControls({ storage: s });
    const heard = [];
    c.onChange((on, why) => heard.push([on, why]));
    assert.equal(c.get(), true);
    c.set(false);
    assert.equal(s.v, 'off');
    assert.equal(createTabletControls({ storage: s }).get(), false);
    c.set(true);
    assert.deepEqual(heard, [[false, 'off'], [true, 'on']]);
  });

  it('a real keyboard\'s walking key puts them away once, and never against the player\'s own choice', () => {
    const s = store();
    const c = createTabletControls({ storage: s });
    assert.equal(c.keyDown(key('KeyQ')), false, 'a panel key is not walking');
    assert.equal(c.keyDown(key('ArrowLeft', { isTrusted: false })), false, 'the controls\' own press');
    assert.equal(c.keyDown(key('KeyA', { metaKey: true })), false, 'select all');
    assert.equal(c.keyDown(key('KeyA', { target: { tagName: 'TEXTAREA' } })), false, 'typing in chat');
    assert.equal(c.get(), true);
    assert.equal(c.keyDown(key('ArrowLeft')), true);
    assert.equal(c.get(), false);
    assert.equal(s.v, 'keys');
    assert.equal(c.keyDown(key('ArrowLeft')), false, 'said once');
    c.set(true);
    assert.equal(c.keyDown(key('ArrowLeft')), false);
    assert.equal(c.get(), true, 'the player asked for them');
  });

  it('a private window without storage still works', () => {
    const c = createTabletControls({ storage: { getItem() { throw new Error('no'); }, setItem() { throw new Error('no'); } } });
    assert.equal(c.get(), true);
    assert.equal(c.set(false), false);
  });

  it('lines name the controls only where they show', () => {
    const win = (device, cls = '') => ({ GRODDLE_DEVICE: device, document: { documentElement: { classList: { contains: (c) => c === cls } } } });
    assert.equal(hasTouchControls(win('phone')), true);
    assert.equal(hasTouchControls(win('tablet', 'touch-tablet')), true);
    assert.equal(hasTouchControls(win('tablet')), false);
    assert.equal(hasTouchControls(win('computer')), false);
    assert.equal(touchWords('Click anywhere', false), 'Click anywhere');
  });
});

describe('#1789: the bed at hand (pure)', () => {
  const beds = [{ x: 0, y: 870, w: 200, id: 'a' }, { x: 400, y: 870, w: 200, id: 'b' }];
  it('is the nearest one the feet stand by', () => {
    assert.equal(bedAtHand(beds, { x: 90, y: 870 }).id, 'a');
    assert.equal(bedAtHand(beds, { x: 260, y: 870 }).id, 'b');
    assert.equal(bedAtHand(beds, { x: 160, y: 850 }).id, 'a', 'just past its side');
    assert.equal(bedAtHand(beds, { x: 200, y: 870 }), null, 'between them');
    assert.equal(bedAtHand(beds, { x: 0, y: 600 }), null, 'on a floor above');
    assert.equal(bedAtHand([], { x: 0, y: 0 }), null);
  });
});

it('the phone\'s own class stays the phone\'s: a tablet never takes its layout', () => {
  const src = readFileSync(join(root, 'public/js/touch-controls.js'), 'utf8');
  assert.match(src, /if \(!tablet\) html\.classList\.add\('touch-phone'\)/);
});

let chromium = null;
try { chromium = (await import('playwright')).chromium; } catch { /* no Playwright */ }

describe('#1786, #1789 and #1790 in Chrome', { skip: !chromium && 'no playwright' }, () => {
  const WAIT = 30 * 60_000;
  const PHONE = { viewport: { width: 430, height: 873 }, hasTouch: true, isMobile: true, userAgent: 'Mozilla/5.0 (iPhone; CPU iPhone OS 18_0 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/18.0 Mobile/15E148 Safari/604.1' };
  const IPAD = { viewport: { width: 1080, height: 790 }, hasTouch: true, isMobile: true, userAgent: 'Mozilla/5.0 (iPad; CPU OS 18_0 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/18.0 Mobile/15E148 Safari/604.1' };
  let server = null;
  let chrome = null;
  beforeAll(async () => {
    const { openBrowser } = await import('../tools/qa/browser.mjs');
    const { startServer } = await import('../tools/qa/serve.mjs');
    chrome = await openBrowser({ label: '#1786 touch test', waitMs: WAIT });
    server = await startServer({ root: join(root, 'public') });
  }, { timeout: WAIT + 60_000 });
  afterAll(async () => {
    await chrome?.close();
    await server?.stop();
  });

  async function open(device, query) {
    const ctx = await chrome.browser.newContext(device);
    await ctx.addInitScript(() => { try { sessionStorage.setItem('groddle-play-once', '1'); } catch { /* none */ } });
    const page = await ctx.newPage();
    await page.goto(`http://127.0.0.1:${server.address().port}/play/?autostart=1&questoffer=off&hstip=0&fresh=1&resetgame=1&qurazy=off&companions=0&ui=modern&awardautoclose=1&seasonnotice=off&weather=off&timedemo=day${query}#play`);
    await page.waitForFunction(() => window.groddlePack?.grant && !document.body.classList.contains('is-booting'), null, { timeout: 60_000 });
    await page.waitForTimeout(2500);
    return { ctx, page };
  }
  const box = (page, sel) => page.evaluate((s) => {
    const e = document.querySelector(s);
    if (!e?.checkVisibility()) return null;
    const r = e.getBoundingClientRect();
    return { left: r.left, top: r.top, right: r.right, bottom: r.bottom };
  }, sel);
  const data = (page, k) => page.evaluate((n) => document.querySelector('#game-root > canvas').dataset[n] || '', k);

  it('an iPad: the controls over the computer\'s screen, clear of the open Social drawer, away for a keyboard', { timeout: 100_000 }, async () => {
    const { ctx, page } = await open(IPAD, '&homedemo=home');
    const cls = () => page.evaluate(() => document.documentElement.className);
    assert.match(await cls(), /touch-tablet/);
    assert.doesNotMatch(await cls(), /touch-phone|phone-layout/);
    const x0 = Number(await data(page, 'playerX'));
    const stick = await box(page, '.touch-stick');
    const cdp = await ctx.newCDPSession(page);
    const at = (dx) => [{ x: stick.left + 66 + dx, y: stick.top + 66 }];
    await cdp.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: at(0) });
    await cdp.send('Input.dispatchTouchEvent', { type: 'touchMove', touchPoints: at(44) });
    await page.waitForTimeout(700);
    await cdp.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] });
    assert.ok(Number(await data(page, 'playerX')) > x0 + 40, 'the stick walks');
    await page.evaluate(() => document.querySelector('.local-chat-dock button')?.click());
    await page.waitForFunction(() => document.getElementById('local-chat-dock')?.classList.contains('is-open'));
    await page.waitForTimeout(700);
    const drawer = await box(page, '#local-chat-dock');
    const jump = await box(page, '.touch-jump');
    if (drawer.bottom > jump.top) assert.ok(jump.right <= drawer.left, `Jump ${jump.right} clear of the drawer ${drawer.left}`);
    await page.evaluate(() => document.activeElement?.blur?.());
    await page.keyboard.press('ArrowLeft');
    assert.equal(await box(page, '.touch-stick'), null, 'a keyboard puts them away');
    assert.doesNotMatch(await cls(), /touch-tablet/);
    await ctx.close();
  });

  it('a phone: Water all beside Act waters the bed', { timeout: 100_000 }, async () => {
    const { ctx, page } = await open(PHONE, '&homedemo=cultivate&gardenstates=1');
    await page.evaluate(() => window.groddlePack.grant({ watering_can: 1 }));
    await page.evaluate(() => [...document.querySelectorAll('.hb-banner button')].pop()?.click());
    await page.waitForFunction(() => Number(document.querySelector('#game-root > canvas').dataset.waterAllButton) > 1, null, { timeout: 8000 });
    const dry = Number(await data(page, 'waterAllButton'));
    const water = await box(page, '.touch-water');
    const act = await box(page, '.touch-act');
    const stick = await box(page, '.touch-stick');
    assert.ok(water.right <= act.left && water.left >= stick.right, 'between the stick and Act');
    assert.ok(water.right - water.left >= 60);
    await page.locator('.touch-water').tap();
    await page.waitForTimeout(3200);
    assert.ok(Number(await data(page, 'waterAllButton')) < dry - 1, 'more than one plot was watered');
    await ctx.close();
  });

  for (const [name, query] of [['house', '&homedemo=interior&homeyarddemo=cultivate'], ['Ground treehouse', '&qa=treehouse-ground-inside']]) {
    it(`a phone: in a ${name}'s yard the feet stand over the controls, in and out of Cultivate`, { timeout: 100_000 }, async () => {
      const { ctx, page } = await open(PHONE, query);
      if (name !== 'house') {
        const hold = (type) => page.evaluate((t) => window.dispatchEvent(new KeyboardEvent(t, { key: 'ArrowLeft', code: 'ArrowLeft', bubbles: true })), type);
        await page.waitForTimeout(2500);
        await hold('keydown');
        await page.waitForFunction(() => Number(document.querySelector('#game-root > canvas').dataset.playerX) < -300, null, { timeout: 20_000 });
        await hold('keyup');
        await page.waitForTimeout(800);
      }
      const feet = () => page.evaluate(() => {
        const c = document.querySelector('#game-root > canvas');
        const d = c.dataset;
        const stick = document.querySelector('.touch-stick').getBoundingClientRect();
        return { feet: c.getBoundingClientRect().top + (Number(d.playerY) - Number(d.cameraY)) * Number(d.stageScale), controls: Math.min(stick.top, document.querySelector('.touch-act').getBoundingClientRect().top) };
      });
      const first = await feet();
      assert.ok(first.feet < first.controls, JSON.stringify(first));
      await page.evaluate(() => { const open = document.querySelector('[data-home-builder]'); const b = [...document.querySelectorAll('button')].find((e) => e.checkVisibility() && /^\s*Cultivate/.test(e.textContent)); if (open) [...document.querySelectorAll('.hb-banner button')].pop()?.click(); else b?.click(); });
      await page.waitForTimeout(1800);
      const second = await feet();
      assert.ok(second.feet < second.controls, JSON.stringify(second));
      await ctx.close();
    });
  }
});
