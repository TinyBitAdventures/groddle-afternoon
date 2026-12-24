/**
 * I602: the People window (Buddies and Groups) opens at the left like Quests and Projects, the street bright and
 * playable beside it; one side window at a time; its rows and forms fit the narrow window. A phone keeps the full
 * screen, Classic its own window, and Auctions the centred one. In Chrome, in the real game with a made-up site.
 * Run: node --test tests/i602-people-side-window.test.js
 */
import { after, before, describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { join } from 'node:path';
import { fakeSite, openMore, openPeoplePage, openTab, root } from './people-browser.js';

let playwright = null;
try { await import('../tools/qa/playwright-env.mjs'); playwright = await import('playwright'); } catch { /* no Playwright */ }

describe('I602: the People side window', { skip: !playwright && 'no playwright' }, () => {
  let server;
  let chrome;
  let base;
  before(async () => {
    const { openBrowser } = await import('../tools/qa/browser.mjs');
    const { startServer } = await import('../tools/qa/serve.mjs');
    chrome = await openBrowser({ label: 'I602 people side window', waitMs: 30 * 60_000 });
    server = await startServer({ root: join(root, 'public') });
    base = `http://127.0.0.1:${server.address().port}`;
  }, { timeout: 31 * 60_000 });
  after(async () => {
    await chrome?.close();
    await server?.stop();
  });

  const state = (page) => page.evaluate(() => {
    const shade = document.getElementById('people-shade');
    const g = document.getElementById('game-root');
    const r = shade.getBoundingClientRect();
    return { open: !shade.hidden, sheet: g.dataset.sheet || '', inset: parseFloat(g.style.getPropertyValue('--inset-l')) || 0, left: r.left, width: r.width, bg: getComputedStyle(shade).backgroundColor, modal: shade.querySelector('.sw-win').getAttribute('aria-modal'), quests: !document.getElementById('quest-panel').hidden };
  });
  /** What in the window is wider than it, or cut off at its side. */
  const spills = (page) => page.evaluate(() => {
    const win = document.querySelector('#people-shade .sw-win');
    const w = win.getBoundingClientRect();
    return [...win.querySelectorAll('button, input, textarea, .sw-row, .sw-card, .sw-expand, .sw-seg, .sw-pchip, .grp-who-line')].filter((e) => e.getClientRects().length).map((e) => ({ e, r: e.getBoundingClientRect() }))
      .filter(({ e, r }) => r.right > w.right + 1 || r.left < w.left - 1 || (e.matches('button.sw-btn, .sw-seg button') && e.scrollWidth > e.clientWidth + 1))
      .map(({ e, r }) => `${e.className} "${e.textContent.slice(0, 30)}" ${Math.round(r.left)}-${Math.round(r.right)}`);
  });
  const x = (page) => page.evaluate(() => globalThis.__engine.player?.x ?? globalThis.groddleQA?.snapshot?.().player?.x);

  it('sits at the left, shifts the pack over, and leaves the street bright, clickable and walkable', { timeout: 90_000 }, async () => {
    const ctx = await chrome.browser.newContext({ viewport: { width: 1280, height: 800 } });
    const page = await openPeoplePage(ctx, base, fakeSite());
    await openTab(page, 'groups');
    await page.waitForTimeout(500);
    const s = await state(page);
    assert.deepEqual([s.open, s.sheet, s.width, s.modal, s.bg], [true, 'people-shade', 360, null, 'rgba(0, 0, 0, 0)']);
    assert.ok(s.left >= 0 && s.left < 20 && s.inset > s.width, JSON.stringify(s));
    assert.equal(await page.evaluate(() => document.elementFromPoint(800, 650)?.tagName), 'CANVAS', 'the street takes the click');
    // Walking with the title in focus.
    const from = await x(page);
    await page.keyboard.down('ArrowRight');
    await page.waitForTimeout(700);
    await page.keyboard.up('ArrowRight');
    assert.ok((await x(page)) > from + 20, `walked from ${from} to ${await x(page)}`);
    assert.equal((await state(page)).open, true);
    // Typing stays in the search box.
    await page.click('[data-groups-q]');
    await page.waitForTimeout(400);
    const still = await x(page);
    await page.keyboard.type('dq was');
    await page.waitForTimeout(300);
    assert.equal(await page.inputValue('[data-groups-q]'), 'dq was');
    assert.ok(Math.abs((await x(page)) - still) < 5, 'the letters do not walk the avatar');
    assert.equal((await state(page)).quests, false);
    await ctx.close();
    assert.deepEqual(page.errors, []);
  });

  it('one side window at a time, and Escape closes the menu, then the window, from inside it or from the street', { timeout: 90_000 }, async () => {
    const ctx = await chrome.browser.newContext({ viewport: { width: 1280, height: 800 } });
    const page = await openPeoplePage(ctx, base, fakeSite());
    await openTab(page, 'groups');
    await page.waitForTimeout(300);
    await page.keyboard.press('q');
    await page.waitForTimeout(400);
    let s = await state(page);
    assert.deepEqual([s.open, s.quests, s.sheet], [false, true, 'quest-panel'], 'Quests takes its place');
    await openTab(page, 'buddies');
    await page.waitForTimeout(400);
    s = await state(page);
    assert.deepEqual([s.open, s.quests, s.sheet], [true, false, 'people-shade'], 'and the other way');
    await page.click('[data-buddy-more="2"], [data-sw-more]');
    assert.equal(await page.isVisible('#people-shade [data-sw-menu]'), true);
    await page.keyboard.press('Escape');
    assert.deepEqual([await page.isVisible('#people-shade [data-sw-menu]'), (await state(page)).open], [false, true]);
    await page.keyboard.press('Escape');
    assert.equal((await state(page)).open, false);
    await openTab(page, 'groups');
    await page.waitForTimeout(300);
    await page.evaluate(() => document.activeElement?.blur());
    await page.keyboard.press('Escape');
    await page.waitForTimeout(200);
    s = await state(page);
    assert.deepEqual([s.open, s.sheet, s.inset], [false, '', 0], 'from the street');
    // Space on a button in the window presses it, and does not jump.
    await openTab(page, 'groups');
    await page.waitForTimeout(300);
    await page.focus('[data-people-tab="buddies"]');
    await page.keyboard.press('Space');
    assert.equal(await page.isVisible('[data-buddies-panel]'), true);
    await ctx.close();
    assert.deepEqual(page.errors, []);
  });

  for (const [width, height] of [[1280, 800], [1024, 700]]) {
    it(`every tab and form fits at ${width}x${height}: the second button is in the menu, long names, members, invite, make, edit`, { timeout: 90_000 }, async () => {
      const ctx = await chrome.browser.newContext({ viewport: { width, height } });
      const page = await openPeoplePage(ctx, base, fakeSite());
      await openTab(page, 'buddies');
      await page.waitForTimeout(300);
      assert.deepEqual(await spills(page), [], 'Buddies');
      await openTab(page, 'groups');
      await page.waitForTimeout(400);
      assert.deepEqual(await spills(page), [], 'Groups');
      assert.equal(await page.isVisible('[data-group-invite="7"]'), false);
      await openMore(page, 7);
      await page.click('[data-group-invite-more="7"]');
      await page.waitForTimeout(400);
      assert.deepEqual(await spills(page), [], 'Members and Invite');
      assert.equal(await page.locator('#people-shade .grp-people button:not(.sw-btn):not(.sw-pchip)').count(), 0, 'no bare buttons among the members');
      await openMore(page, 7);
      await page.click('[data-group-edit="7"]');
      await page.click('[data-group-edit-mode="private"]');
      await page.waitForTimeout(200);
      assert.deepEqual(await spills(page), [], 'Edit');
      assert.equal(await page.evaluate(() => { const f = document.querySelector('[data-group-edit-form]').getBoundingClientRect(); const b = document.querySelector('.grp-panel .sw-body').getBoundingClientRect(); return f.top < b.bottom - 60; }), true, 'the form is in view');
      await page.click('[data-groups-make-open]');
      await page.waitForTimeout(200);
      assert.deepEqual(await spills(page), [], 'Make');
      // Someone else's news redraws the tab: what is typed, and the caret, stay.
      await page.keyboard.type('Bean Coun');
      await page.evaluate(() => globalThis.__people.client.msg({ t: 'group_renamed', group: 12, name: 'Quiet Beans' }));
      assert.equal(await page.evaluate(() => document.activeElement?.hasAttribute('data-groups-name') || document.activeElement?.outerHTML.slice(0, 200)), true, 'the field is still the one in use');
      await page.keyboard.type('ters');
      assert.equal(await page.inputValue('[data-groups-name]'), 'Bean Counters');
      await ctx.close();
      assert.deepEqual(page.errors, []);
    });
  }

  it('a phone keeps the full screen, and Classic its window over the bright street', { timeout: 120_000 }, async () => {
    let ctx = await chrome.browser.newContext({ viewport: { width: 390, height: 844 }, hasTouch: true, isMobile: true, deviceScaleFactor: 2 });
    let page = await openPeoplePage(ctx, base, fakeSite());
    await openTab(page, 'groups');
    await page.waitForTimeout(400);
    let s = await state(page);
    assert.deepEqual([s.open, s.width, s.left, s.modal, s.sheet], [true, 390, 0, 'true', '']);
    if (process.env.I602_SHOTS) await page.screenshot({ path: `${process.env.I602_SHOTS}/phone.png` });
    await ctx.close();
    ctx = await chrome.browser.newContext({ viewport: { width: 1280, height: 800 } });
    page = await openPeoplePage(ctx, base, fakeSite(), '&ui=classic');
    await openTab(page, 'groups');
    await page.waitForTimeout(400);
    s = await state(page);
    assert.equal(await page.evaluate(() => document.documentElement.dataset.ui), 'classic');
    assert.deepEqual([s.open, s.bg, s.modal], [true, 'rgba(0, 0, 0, 0)', null]);
    assert.equal(await page.isVisible('[data-group-invite="7"]'), true, 'both buttons on the row');
    if (process.env.I602_SHOTS) await page.screenshot({ path: `${process.env.I602_SHOTS}/classic.png` });
    await page.keyboard.press('q');
    await page.waitForTimeout(400);
    s = await state(page);
    assert.deepEqual([s.open, s.quests], [false, true]);
    await ctx.close();
    assert.deepEqual(page.errors, []);
  });
});
