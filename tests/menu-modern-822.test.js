/**
 * MENU822 (report #822, Austin 2026-11-29: "I like the redesign"): the Modern Menu always fits the window
 * (before: it capped only under 760 px tall and ran 66 px off a 1440 x 900 window, its Settings group
 * the tallest part), regrouped as the approved mock: the study row with its progress, icon tiles, You,
 * Social and trade, a footer with Settings and the account; one tabbed Settings window on the gear row
 * and `,` (Classic keeps its 2012 Menu and its own Preferences).
 * Run: node --test tests/menu-modern-822.test.js
 */
import { after, before, describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { existsSync, readFileSync } from 'node:fs';
import { join } from 'node:path';

import { MENU_ROWS, MODERN_MENU_ROWS, MODERN_MENU_SECTIONS, modernMenuRowFor } from '../public/js/ui/topbar.js?v=3ff3de9c';
import { SETTINGS_HINTS, SETTINGS_TABS, accountRows, settingsTabs } from '../public/js/ui/settings-window.js?v=087dd7a0';
// Before playwright loads: its Linux build choice for WebKit (tools/qa/setup-webkit.sh).
import '../tools/qa/playwright-env.mjs';
import { check as iconCheck, SET } from '../tools/menu-icons/build.mjs';

const root = join(import.meta.dirname, '..');
const read = (p) => readFileSync(join(root, p), 'utf8');

let chromium = null;
try {
  ({ chromium } = await import('playwright'));
} catch {
  chromium = null;
}

describe('the Modern Menu layout (pure)', () => {
  it('every Menu row has a Modern place, the sections are the mock\'s', () => {
    assert.deepEqual(MODERN_MENU_SECTIONS.map((s) => s.id), ['m-study', 'm-tiles', 'm-you', 'm-social', 'm-foot']);
    assert.deepEqual(MODERN_MENU_SECTIONS.filter((s) => s.shown).map((s) => s.label), ['You', 'Social and trade']);
    for (const id of Object.keys(MENU_ROWS)) assert.ok(MODERN_MENU_ROWS[id], `${id} has a Modern place`);
    assert.equal(modernMenuRowFor('some-new-row').section, 'm-you', 'a row nobody listed goes last in You');
    assert.equal(MODERN_MENU_ROWS['interface-btn'].section, null, 'Interface moved into Settings');
  });
  it('tiles: the frequent actions; You, Social and trade and the footer as the mock lists them', () => {
    const of = (section) => Object.entries(MODERN_MENU_ROWS).filter(([, r]) => r.section === section).sort((a, b) => a[1].rank - b[1].rank).map(([id]) => id);
    assert.deepEqual(of('m-tiles'), ['menu-quest-btn', 'menu-make-btn', 'menu-map-btn', 'menu-mail-btn', 'img-btn', 'projects-btn', 'feat-btn', 'calendar-btn', 'encyclopedia-btn', 'stuck-btn', 'menu-imagination-btn', 'menu-sound-btn', 'menu-camera-btn']);
    assert.deepEqual(of('m-you'), ['player-card-btn', 'achieve-btn', 'buffs-btn', 'avatar-btn', 'home-btn', 'snaps-btn', 'quoin-focus-btn']);
    assert.deepEqual(of('m-social'), ['buddies-btn', 'groups-btn', 'auctions-btn', 'trade-request-btn', 'keys-btn']);
    assert.deepEqual(of('m-foot').slice(0, 3), ['settings-btn', 'whats-new-btn', 'support-btn']);
    // Classic's places are untouched (its Menu is the 2012 one).
    assert.deepEqual(MENU_ROWS['signout-btn'], { group: 'settings', rank: 3 });
    assert.equal(MENU_ROWS['settings-btn'].key, ',');
  });
  it('Settings: four tabs, Account only with account rows; one short hint per control', () => {
    assert.deepEqual(SETTINGS_TABS.map((t) => t.label), ['Display', 'Sound', 'Controls', 'Account']);
    assert.deepEqual(settingsTabs().map((t) => t.id), ['display', 'sound', 'controls']);
    assert.deepEqual(settingsTabs({ account: true }).map((t) => t.id), ['display', 'sound', 'controls', 'account']);
    const hints = Object.values(SETTINGS_HINTS).flatMap((h) => (typeof h === 'string' ? [h] : Object.values(h)));
    for (const h of hints) {
      assert.ok(h.length <= 60, `short: ${h}`);
      assert.doesNotMatch(h, /—|glitch/i, h);
    }
    const online = accountRows({ 'account-btn': true, 'switch-character-btn': true, 'signout-btn': true });
    assert.deepEqual(online.map((r) => r.press), ['account-btn', 'switch-character-btn', 'signout-btn']);
    const solo = accountRows({ 'account-btn': true, 'multiplayer-btn': true });
    assert.deepEqual(solo.map((r) => r.press), ['multiplayer-btn', 'account-btn']);
    assert.deepEqual(accountRows({}), []);
  });
  it('`,` opens Settings in Modern and Preferences in Classic (classic-prefs.js)', () => {
    const src = read('public/js/classic/classic-prefs.js');
    assert.match(src, /if \(settings && uiState\(\)\.mode === MODERN\) settings\.open\(\);\s*else prefs\.open\(\);/);
    assert.match(read('public/game.js'), /installInterfaceSettings\(\{ engine, avatarPortrait: ownerPortraitUrl, settings: topBar\?\.settings \|\| null \}\);/);
  });
});

describe('the Menu icons', () => {
  it('the files are current (tools/menu-icons/build.mjs --check) and every icon the CSS names is there', () => {
    assert.deepEqual(iconCheck(), []);
    const css = read('public/style.css');
    const block = css.slice(css.indexOf('/* === MENU822 (lane menuk) === */'), css.indexOf('/* === end MENU822 === */'));
    const urls = [...block.matchAll(/url\("([^"]+)"\)/g)].map((m) => m[1].replace(/\?v=[0-9a-f]+$/, ''));
    assert.ok(urls.length >= 30, 'an icon for every row');
    for (const u of urls) assert.ok(existsSync(join(root, 'public', u)), `${u} exists`);
    // Projects is our drawn sign with a cog (Austin's fix), not the sign_stake art (since 2026-11-30 in the
    // illustrated set, tests/menu-icons-set.test.js).
    assert.match(block, /#projects-btn, #menu-featured-btn\) \{ --menu-icon: url\("assets\/ui\/menu\/projects\.svg/);
    assert.ok(SET.projects);
    assert.ok(SET.study && SET.feat, 'the Skills brain and Feat are in the outline set (tests/menu-icons-set.test.js)');
  });
  it('the Menu caps its height at every size (not only under 760 px)', () => {
    const css = read('public/style.css');
    const block = css.slice(css.indexOf('/* === MENU822 (lane menuk) === */'));
    assert.match(block, /\n\[data-ui="modern"\] \.top-bar \.more-list \{\n\s+width: 400px; align-content: start;\n\s+max-height: calc\(100dvh - var\(--hud-h\) - 16px - 80px - var\(--safe-t\) - var\(--safe-b\)\);\n\s+overflow-y: auto;/);
  });
});

const PHONE = {
  viewport: { width: 390, height: 844 }, deviceScaleFactor: 2, isMobile: true, hasTouch: true,
  userAgent: 'Mozilla/5.0 (iPhone; CPU iPhone OS 18_0 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/18.0 Mobile/15E148 Safari/604.1',
};
// The online rows, made as the features make them (same ids and words), so the Menu is online-sized.
const ONLINE_ROWS = [
  ['snaps-btn', 'Snaps'], ['buddies-btn', 'Buddies'], ['groups-btn', 'Groups'], ['auctions-btn', 'Auctions'],
  ['trade-request-btn', 'Make a trade offer'], ['keys-btn', 'House Keys'],
  ['account-btn', 'Account'], ['switch-character-btn', 'Switch character'], ['signout-btn', 'Sign out'],
];

describe('the Modern Menu in Chrome', { skip: !chromium && 'no playwright' }, () => {
  let server = null;
  let chrome = null;
  let base = '';
  before(async () => {
    const { openBrowser } = await import('../tools/qa/browser.mjs');
    const { startServer } = await import('../tools/qa/serve.mjs');
    server = await startServer({ root: join(root, 'public') });
    base = `http://127.0.0.1:${server.address().port}`;
    chrome = await openBrowser({ label: 'menu822 test', waitMs: 30 * 60_000 });
  }, { timeout: 31 * 60_000 });
  after(async () => {
    await chrome?.close();
    await server?.stop?.();
  });

  const open = async (ctxOpts, { ui = 'modern', online = true } = {}) => {
    const ctx = await chrome.browser.newContext(ctxOpts);
    await ctx.addInitScript(() => { try { localStorage.setItem('groddle-play-device', 'qa-game'); } catch { /* no storage */ } });
    const page = await ctx.newPage();
    const errors = [];
    page.on('pageerror', (e) => errors.push(e.message));
    await page.goto(`${base}/play/?autostart=1&questoffer=off&hstip=0&fresh=1&resetgame=1&qurazy=off&companions=0&ui=${ui}&skilldemo=animalkinship_2&skillremaining=40620`);
    await page.waitForFunction(() => window.groddlePack?.grant && document.getElementById('more-list'), null, { timeout: 60_000 });
    await page.waitForTimeout(1500);
    await page.evaluate(() => { for (const b of document.querySelectorAll('button')) if (/^(Got it|OK|Close|Never mind|Not right now)$/.test(b.textContent.trim()) && b.offsetParent) b.click(); });
    if (online) {
      await page.evaluate((rows) => {
        document.documentElement.dataset.mode = 'multiplayer';
        const list = document.getElementById('more-list');
        for (const [id, label] of rows) {
          if (document.getElementById(id)) continue;
          const b = Object.assign(document.createElement('button'), { type: 'button', id, className: 'chrome-btn', textContent: label });
          list.append(b);
        }
      }, ONLINE_ROWS);
    }
    return { ctx, page, errors };
  };
  const measure = (page) => page.evaluate(() => {
    const list = document.getElementById('more-list');
    const r = list.getBoundingClientRect();
    const pack = document.querySelector('#pack-row')?.getBoundingClientRect();
    return { bottom: r.bottom, top: r.top, vh: innerHeight, scrollH: list.scrollHeight, clientH: list.clientHeight, overflowY: getComputedStyle(list).overflowY, packTop: pack?.top ?? innerHeight };
  });

  for (const [w, h] of [[1329, 737], [1440, 900]]) {
    it(`${w}x${h}, online-sized: the Menu fits above the pack row, whole, in its sections`, { timeout: 150_000 }, async () => {
      const { ctx, page, errors } = await open({ viewport: { width: w, height: h } });
      try {
        await page.locator('#more-btn').click();
        await page.waitForTimeout(400);
        const m = await measure(page);
        assert.ok(m.bottom <= m.packTop, `the Menu ends at ${m.bottom}, above the pack row at ${m.packTop}`);
        assert.ok(m.scrollH <= m.clientH + 1, `nothing hidden below (${m.scrollH} > ${m.clientH})`);
        assert.equal(m.overflowY, 'auto', 'its own scroll as a safety net');
        const shown = await page.evaluate(() => [...document.querySelectorAll('#more-list .menu-group')].filter((g) => g.getClientRects().length).map((g) => g.dataset.menuGroup));
        assert.deepEqual(shown, ['m-study', 'm-tiles', 'm-you', 'm-social', 'm-foot']);
        assert.equal(await page.locator('#more-list [data-menu-control="night-tint"]').isVisible(), false, 'the old Settings group lives in the Settings window');
        assert.deepEqual(errors, []);
      } finally {
        await ctx.close();
      }
    });
  }

  it('390x844 phone: a bottom sheet that fits and scrolls, 44 px rows, tiles four across', { timeout: 150_000 }, async () => {
    const { ctx, page, errors } = await open(PHONE);
    try {
      await page.locator('#more-btn').tap();
      await page.waitForTimeout(500);
      const m = await measure(page);
      assert.ok(m.bottom <= m.vh, `inside the screen (${m.bottom} of ${m.vh})`);
      assert.equal(m.overflowY, 'auto');
      const rows = await page.evaluate(() => ['achieve-btn', 'buddies-btn', 'signout-btn'].map((id) => document.getElementById(id).getBoundingClientRect().height));
      for (const hgt of rows) assert.ok(hgt >= 44, `44 px rows (${hgt})`);
      const cols = await page.evaluate(() => getComputedStyle(document.querySelector('[data-menu-group="m-tiles"]')).gridTemplateColumns.split(' ').length);
      assert.equal(cols, 4);
      assert.equal(await page.locator('#menu-camera-btn').isVisible(), true, 'Camera Mode is a tile');
      assert.equal(await page.locator('#skills-btn').isVisible(), false, 'the study row is the phone\'s own');
      assert.deepEqual(errors, []);
    } finally {
      await ctx.close();
    }
  });

  it('every entry opens what it did before', { timeout: 240_000 }, async () => {
    const { ctx, page, errors } = await open({ viewport: { width: 1440, height: 900 } }, { online: false });
    try {
      await page.evaluate(() => { window.__opened = []; window.open = (u) => { window.__opened.push(String(u)); return null; }; });
      const visible = () => page.evaluate(() => [...document.querySelectorAll('.side-panel, .glitch-modal, [role="dialog"], .player-menu, .ui-sheet, #imagination-panel, .settings-shade, .wn-shade')]
        .filter((e) => e.getClientRects().length && getComputedStyle(e).visibility !== 'hidden').map((e) => e.id || e.className));
      const rows = ['skills-btn', 'img-btn', 'projects-btn', 'feat-btn', 'calendar-btn', 'encyclopedia-btn', 'stuck-btn', 'player-card-btn', 'achieve-btn', 'buffs-btn', 'avatar-btn', 'home-btn', 'settings-btn', 'whats-new-btn'];
      for (const id of rows) {
        await page.mouse.click(700, 420);
        await page.keyboard.press('Escape');
        await page.waitForTimeout(150);
        // Whatever a row before left up (a conversation, a panel) goes first.
        await page.evaluate(() => { for (const b of document.querySelectorAll('#quest-dialogue button, .side-panel:not([hidden]) [class*="close"], .glitch-modal:not([hidden]) [class*="close"]')) if (b.getClientRects().length && /^(×|Close|Never mind|Not right now|OK|Got it|Bye|Goodbye)$/i.test(b.textContent.trim() || b.getAttribute('aria-label') || '')) b.click(); });
        await page.waitForTimeout(200);
        const beforeOpen = await visible();
        await page.evaluate(() => document.getElementById('more-btn').click());
        await page.waitForTimeout(150);
        assert.equal(await page.locator(`#${id}`).isVisible(), true, `${id} is in the Menu`);
        await page.evaluate((rowId) => document.getElementById(rowId).click(), id);
        await page.waitForTimeout(500);
        const opened = (await visible()).filter((x) => !beforeOpen.includes(x));
        const external = await page.evaluate(() => window.__opened.length);
        const stuck = await page.evaluate(() => document.querySelector('#game-root canvas')?.dataset.stuckMenu || '');
        assert.ok(opened.length || (id === 'encyclopedia-btn' && external) || (id === 'stuck-btn' && stuck), `${id} opened something (${opened.join(',')})`);
        assert.equal(await page.locator('#more-list').isHidden(), true, `${id}: a pick closes the Menu`);
        for (let i = 0; i < 3; i++) await page.keyboard.press('Escape');
        await page.waitForTimeout(200);
      }
      // Support the game: the same link, its own tab.
      assert.equal(await page.locator('#support-btn').getAttribute('target'), '_blank');
      assert.deepEqual(errors, []);
    } finally {
      await ctx.close();
    }
  });

  it('the gear and `,` open Settings, whose controls change the same settings; Classic keeps its Menu and Preferences', { timeout: 240_000 }, async () => {
    const { ctx, page, errors } = await open({ viewport: { width: 1440, height: 900 } }, { online: false });
    try {
      const calm = async () => {
        for (let i = 0; i < 3; i++) {
          await page.evaluate(() => { for (const b of document.querySelectorAll('#quest-dialogue button')) if (b.getClientRects().length && /^(Close|Not right now)$/i.test(b.textContent.trim())) b.click(); });
          await page.waitForTimeout(200);
        }
      };
      await page.locator('#more-btn').click();
      await page.locator('#settings-btn').click();
      await page.waitForSelector('#settings-shade:not([hidden])');
      await page.keyboard.press(',');
      await page.waitForSelector('#settings-shade', { state: 'hidden' });
      // `,` toggles Settings in Modern.
      await calm();
      await page.mouse.click(700, 420);
      await page.keyboard.press(',');
      await page.waitForSelector('#settings-shade:not([hidden])');
      // One id once in the page (a second settings-zoom-keys made the words "Zoom keys" dead), and every
      // title's words reach its control.
      const dupes = await page.evaluate(() => {
        const ids = [...document.querySelectorAll('#settings-shade [id]')].map((e) => e.id);
        return ids.filter((id) => document.querySelectorAll(`[id="${id}"]`).length > 1);
      });
      assert.deepEqual(dupes, [], 'unique ids across the Settings window');
      await page.locator('[data-settings-tab="controls"]').click();
      const keysWas = await page.locator('[data-zoom-keys-control="settings"] input').isChecked();
      await page.locator('[data-zoom-keys-control="settings"] label.set-title').click();
      assert.equal(await page.locator('[data-zoom-keys-control="settings"] input').isChecked(), !keysWas, 'tapping "Zoom keys" flips it');
      await page.locator('[data-zoom-keys-control="settings"] label.set-title').click();
      assert.equal(await page.evaluate(() => [...document.querySelectorAll('#settings-window label[for]')].filter((l) => !document.getElementById(l.htmlFor)).length), 0, 'no title points at nothing');
      // Night tint, Street map: the Settings switch and the Menu's own move together (one setting).
      for (const [ctl, menuId] of [['night-tint', 'menu-night-tint'], ['street-map', 'menu-street-map']]) {
        await page.locator('[data-settings-tab="display"]').click();
        const box = page.locator(`[data-${ctl}-control="settings"] input`);
        const was = await box.isChecked();
        await box.click();
        assert.equal(await page.locator(`#${menuId}`).isChecked(), !was, `${ctl}: the Menu's switch follows`);
        await box.click();
        assert.equal(await page.locator(`#${menuId}`).isChecked(), was);
      }
      // Effects level: the bar's Sound slider shows the new level.
      await page.locator('[data-settings-tab="sound"]').click();
      await page.locator('#settings-effects').fill('40');
      await page.keyboard.press(',');
      await page.waitForSelector('#settings-shade', { state: 'hidden' });
      await page.locator('#sound-btn').click();
      assert.equal(await page.locator('#sfx-volume').inputValue(), '40');
      await page.keyboard.press('Escape');
      // Interface: Classic swaps the skin and closes Settings; Classic's `,` is Preferences, its Menu the 2012 groups.
      await calm();
      await page.mouse.click(700, 420);
      await page.keyboard.press(',');
      await page.locator('[data-settings-tab="display"]').click();
      await page.locator('[data-interface-control="settings"] button[data-value="classic"]').click();
      await page.waitForFunction(() => document.documentElement.dataset.ui === 'classic');
      assert.equal(await page.locator('#settings-shade').isHidden(), true);
      await page.mouse.click(5, 5);
      await page.keyboard.press(',');
      await page.waitForSelector('#prefs-shade:not([hidden])');
      await page.keyboard.press('Escape');
      await page.locator('#more-btn').click();
      const groups = await page.evaluate(() => [...document.querySelectorAll('#more-list .menu-group')].filter((g) => g.getClientRects().length).map((g) => g.dataset.menuGroup));
      assert.deepEqual(groups.filter((g) => g.startsWith('m-')), [], 'Classic shows no Modern sections');
      assert.ok(groups.includes('me') && groups.includes('world'), `Classic's own groups (${groups})`);
      assert.equal(await page.locator('#settings-btn').isVisible(), false, 'Classic has no Settings row');
      assert.equal(await page.locator('#interface-btn').isVisible(), true, 'Classic keeps Interface: Modern');
      assert.deepEqual(errors, []);
    } finally {
      await ctx.close();
    }
  });
});

describe('the Settings sheet on a phone (WebKit)', { skip: !chromium && 'no playwright' }, () => {
  let server = null;
  let chrome = null;
  let base = '';
  before(async () => {
    const { openBrowser } = await import('../tools/qa/browser.mjs');
    const { startServer } = await import('../tools/qa/serve.mjs');
    server = await startServer({ root: join(root, 'public') });
    base = `http://127.0.0.1:${server.address().port}`;
    chrome = await openBrowser({ engine: 'webkit', label: 'menu822 phone settings test', waitMs: 30 * 60_000 });
  }, { timeout: 31 * 60_000 });
  after(async () => {
    await chrome?.close();
    await server?.stop?.();
  });

  for (const [w, h] of [[390, 844], [844, 390]]) {
    it(`${w}x${h}: every tab stays reachable, after a reopen too, and the sheet runs edge to edge`, { timeout: 150_000 }, async () => {
      const ctx = await chrome.browser.newContext({ ...PHONE, viewport: { width: w, height: h } });
      await ctx.addInitScript(() => { try { localStorage.setItem('groddle-play-device', 'qa-game'); } catch { /* no storage */ } });
      const page = await ctx.newPage();
      const errors = [];
      page.on('pageerror', (e) => errors.push(e.message));
      try {
        await page.goto(`${base}/play/?autostart=1&questoffer=off&hstip=0&fresh=1&resetgame=1&qurazy=off&companions=0&ui=modern`);
        await page.waitForFunction(() => window.groddlePack?.grant && document.getElementById('settings-btn'), null, { timeout: 60_000 });
        await page.waitForTimeout(1500);
        // Online-sized: the account rows give the Account tab something.
        await page.evaluate((rows) => {
          const list = document.getElementById('more-list');
          for (const [id, label] of rows) if (!document.getElementById(id)) list.append(Object.assign(document.createElement('button'), { type: 'button', id, className: 'chrome-btn', textContent: label }));
        }, ONLINE_ROWS);
        const openSettings = async () => {
          await page.evaluate(() => { document.getElementById('more-btn').click(); document.getElementById('settings-btn').click(); });
          await page.waitForSelector('#settings-shade:not([hidden])');
        };
        const tabsHeight = () => page.evaluate(() => document.querySelector('#settings-window .settings-tabs').getBoundingClientRect().height);
        // A new item's discovery card (#item-info, over the sheet) can come up late under load and take a tap (as bag-packing, def53d75964).
        const shutLateCard = () => page.evaluate(() => document.querySelector('#item-info:not([hidden]) [data-item-info-close]')?.click());
        await openSettings();
        const edge = await page.evaluate(() => { const r = document.getElementById('settings-window').getBoundingClientRect(); return { left: r.left, right: r.right, bottom: r.bottom, w: innerWidth, h: innerHeight }; });
        assert.equal(edge.left, 0, 'from the left edge');
        assert.ok(Math.abs(edge.right - edge.w) < 0.5, `to the right edge (${edge.right} of ${edge.w})`);
        for (const tab of ['display', 'sound', 'controls', 'account']) {
          await shutLateCard();
          await page.locator(`[data-settings-tab="${tab}"]`).tap({ timeout: 5000 });
          assert.ok(await tabsHeight() >= 30, `${tab}: the tabs keep their height (${await tabsHeight()})`);
        }
        // Settings reopens on the tab it was on (Sound was the one that hid the tabs): the others are a tap away.
        await shutLateCard();
        await page.locator('[data-settings-tab="sound"]').tap();
        await page.locator('#settings-window .settings-done').tap();
        await page.waitForSelector('#settings-shade', { state: 'hidden' });
        await openSettings();
        assert.equal(await page.locator('[data-settings-tab="sound"]').getAttribute('aria-selected'), 'true');
        for (const tab of ['controls', 'account', 'display']) {
          await shutLateCard();
          await page.locator(`[data-settings-tab="${tab}"]`).tap({ timeout: 5000 });
          assert.equal(await page.locator(`[data-settings-tab="${tab}"]`).getAttribute('aria-selected'), 'true', `${tab} after a reopen`);
        }
        assert.deepEqual(errors, []);
      } finally {
        await ctx.close();
      }
    });
  }
});
