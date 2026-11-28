/**
 * Report #778 (Android Chrome, upright, 360x629, Your House): "Show me one" in the Quests sheet opened
 * the New Quest card inside the sheet at the list's top + 10 (game.js questLogCardSpot, QuestsDialog.as
 * 231-233), with no height limit and no scroll, so the card ran past the screen's bottom and its last
 * page's "Ok, I'll do it!" could not be tapped. Glitch's dialog was at least 400 px tall; a phone's sheet
 * is not.
 * - pure: familiar.js logCardFit lifts the card until its foot fits, never above the room's top, and
 *   gives what still does not fit a scrolling height;
 * - the real game, in Chrome at 360x629, 390x664 and 360x500 and in WebKit: every page of the card, and every button on
 *   it, is on the screen and takes a tap; on a computer the card keeps the source's spot (list top + 10).
 * Run: node --test tests/quest-card-in-log-778.test.js (GRODDLE_TEST_PURE=1: the pure checks only).
 */
import { after, before, describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { logCardFit } from '../public/js/familiar.js?v=5ef4240b';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');
const read = (p) => readFileSync(join(root, p), 'utf8');

describe('#778 the in-log offer card on a phone (pure)', () => {
  it('a card that fits stays at its spot', () => {
    assert.deepEqual(logCardFit({ top: 330, height: 200, roomTop: 160, roomBottom: 550 }), { top: 330, maxH: 220 });
  });
  it('a card that runs past the room rises until its foot fits', () => {
    // The report: the list's top + 10 at 446, a 218 px card, the sheet ending at 559.
    assert.deepEqual(logCardFit({ top: 446, height: 218, roomTop: 281, roomBottom: 559 }), { top: 341, maxH: 218 });
  });
  it('it never rises above the room, and what does not fit gets a scrolling height', () => {
    assert.deepEqual(logCardFit({ top: 400, height: 500, roomTop: 229, roomBottom: 430 }), { top: 229, maxH: 201 });
  });
  it('a spot above the room\'s top (a sheet still sliding in) is not pushed down', () => {
    assert.deepEqual(logCardFit({ top: 223, height: 180, roomTop: 281, roomBottom: 559 }), { top: 223, maxH: 336 });
  });
  it('game.js fits the card on phones only, again on the layout pass; style.css scrolls the words', () => {
    const game = read('public/game.js');
    const css = read('public/style.css');
    assert.match(game, /if \(inLog\) fitLogCard\(modal\);/);
    assert.match(game, /if \(!TOUCH_PHONE \|\| !modal \|\| modal\.hidden \|\| modal\.dataset\.inLog !== 'true'\) return;/);
    assert.match(game, /if \(questDialogueState\?\.inLog\) fitLogCard\(\);/);
    assert.match(css, /\[data-in-log="true"\]\[data-log-fit="phone"\] \.quest-dialogue-copy \{\s*flex: 0 1 auto; min-height: 3em; overflow-y: auto;/);
  });
});

let playwright = null;
try { await import('../tools/qa/playwright-env.mjs'); playwright = await import('playwright'); } catch { /* no Playwright */ }

const QUEST = 'intermediateadmixing_make_powder'; // "Begin with The Beaker", the card in the report's picture
const ANDROID_UA = 'Mozilla/5.0 (Linux; Android 15; SM-S938U) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Mobile Safari/537.36';
const IPHONE_UA = 'Mozilla/5.0 (iPhone; CPU iPhone OS 18_0 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) CriOS/131.0.0.0 Mobile/15E148 Safari/604.1';
const phone = (width, height, userAgent) => ({ viewport: { width, height }, isMobile: true, hasTouch: true, deviceScaleFactor: 1, userAgent });

/** Every button's and box's place on the open in-log card, the sheet and the screen. */
const measure = () => {
  const r = (el) => (el ? (({ top, bottom, left, right, height }) => ({ top, bottom, left, right, height }))(el.getBoundingClientRect()) : null);
  const modal = document.querySelector('.quest-dialogue');
  const card = modal?.querySelector('.quest-dialogue-card');
  const btns = [...(modal?.querySelectorAll('.quest-dialogue-actions button, #quest-dialogue-close') || [])].filter((b) => !b.hidden && b.offsetParent);
  const reach = (b) => {
    const x = r(b);
    const y = Math.min(innerHeight - 1, (x.top + x.bottom) / 2);
    return x.bottom <= innerHeight && document.elementFromPoint((x.left + x.right) / 2, y) === b;
  };
  return {
    hidden: modal?.hidden,
    window: { w: innerWidth, h: innerHeight },
    list: r(document.getElementById('quest')),
    card: r(card),
    buttons: btns.map((b) => ({ text: b.textContent.trim() || b.getAttribute('aria-label') || b.id, box: r(b), reachable: reach(b) })),
  };
};

/** "Show me one" in the house, then every page of the card up to its accept (a scripted click on Continue). */
async function walkCard(browser, base, ctxOpts) {
  const ctx = await browser.newContext(ctxOpts);
  await ctx.addInitScript(() => { try { localStorage.setItem('groddle-play-device', 'qa-game'); } catch { /* none */ } });
  const tab = await ctx.newPage();
  const errors = [];
  tab.on('pageerror', (e) => errors.push(e.message));
  try {
    // Your House, and the offer waiting in the log; the demo presses the toast's "Show me" (showWaitingOffer, inLog: true).
    await tab.goto(`${base}/play/?autostart=1&hstip=0&homedemo=interior&questofferdemo=card:${QUEST}`, { waitUntil: 'domcontentloaded', timeout: 60_000 });
    await tab.waitForFunction(() => !document.body.classList.contains('is-booting') && document.getElementById('overlay')?.classList.contains('hidden'), null, { timeout: 60_000 });
    // The start's own cards (Got it, a festival's OK) go first, as a player taps them away.
    for (let i = 0; i < 4; i += 1) {
      await tab.waitForTimeout(800);
      await tab.evaluate(() => { for (const b of document.querySelectorAll('button')) if (['Got it', 'OK'].includes(b.textContent.trim()) && b.offsetParent && !b.closest('.quest-dialogue')) b.click(); });
    }
    const opened = await tab.evaluate(() => { const m = document.querySelector('.quest-dialogue'); return m && !m.hidden; });
    if (!opened) {
      if (await tab.evaluate(() => document.getElementById('quest-panel')?.hidden)) await tab.evaluate(() => document.getElementById('quest-btn').click());
      await tab.waitForSelector('#quest-offer-toast:not([hidden]) [data-quest-toast-show]', { timeout: 8000 });
      await tab.evaluate(() => document.querySelector('#quest-offer-toast [data-quest-toast-show]').click());
    }
    await tab.waitForFunction(() => { const m = document.querySelector('.quest-dialogue'); return m && !m.hidden && m.dataset.inLog === 'true'; }, null, { timeout: 15_000 });
    await tab.waitForTimeout(600);
    const pages = [];
    for (let i = 0; i < 6; i += 1) {
      const m = await tab.evaluate(measure);
      if (m.hidden) break;
      pages.push(m);
      if (await tab.$('.quest-dialogue .quest-dialogue-actions .quest-dialogue-cancel:not([hidden])')) break; // the last page
      const next = await tab.$('.quest-dialogue .quest-dialogue-actions button:not([hidden])');
      if (!next) break;
      await next.evaluate((b) => b.click());
      await tab.waitForTimeout(400);
    }
    return { pages, errors };
  } finally {
    await ctx.close();
  }
}

const LOCK_WAIT_MS = 30 * 60_000;
let server = null;
const IPHONE = (width, height) => ({ ...playwright.devices['iPhone 15 Pro'], viewport: { width, height } });
const RUNS = [
  ['chromium', 'Chrome', [
    ['Android 360x629 (the report)', () => phone(360, 629, ANDROID_UA)],
    ['iPhone 390x664', () => phone(390, 664, IPHONE_UA)],
    ['a short screen, 360x500', () => phone(360, 500, ANDROID_UA)],
  ]],
  ['webkit', 'WebKit', [
    ['iPhone 15 Pro 390x664', () => IPHONE(390, 664)],
    ['360x629', () => IPHONE(360, 629)],
  ]],
];
for (const [engine, label, sizes] of RUNS) {
  describe(`#778 the New Quest card opened from the Quests sheet (${label}, the real game)`, { skip: (!playwright && 'no playwright') || (process.env.GRODDLE_TEST_PURE === '1' && 'GRODDLE_TEST_PURE') }, () => {
    let br = null;
    before(async () => {
      const { openBrowser } = await import('../tools/qa/browser.mjs');
      if (!server) {
        const { startServer } = await import('../tools/qa/serve.mjs');
        server = await startServer({ root: join(root, 'public') });
      }
      try {
        br = await openBrowser({ label: `#778 in-log card test (${engine})`, waitMs: LOCK_WAIT_MS, ...(engine === 'webkit' ? { engine } : {}) });
      } catch (e) { console.error(`no ${engine}: ${e.message}`); br = null; }
    }, { timeout: LOCK_WAIT_MS + 60_000 });
    after(async () => {
      await br?.close();
      if (engine === 'webkit') await server?.stop();
    });

    for (const [size, opts] of sizes) {
      it(`${size}: every page, and its accept, stays on the screen and takes a tap`, { timeout: 120_000 }, async (t) => {
        if (!br) { t.skip(`no ${engine}`); return; }
        const { pages, errors } = await walkCard(br.browser, `http://127.0.0.1:${server.port}`, opts());
        console.log(engine, size, JSON.stringify(pages.map((m) => ({ card: m.card && [Math.round(m.card.top), Math.round(m.card.bottom)], buttons: m.buttons.map((b) => `${b.text} ${Math.round(b.box.top)}-${Math.round(b.box.bottom)}${b.reachable ? '' : ' NO TAP'}`) }))));
        assert.ok(pages.length >= 2, `${pages.length} pages seen`);
        const bad = [];
        for (const [i, m] of pages.entries()) {
          if (m.card.bottom > m.window.h + 0.5) bad.push(`page ${i + 1}: the card runs to ${Math.round(m.card.bottom)}, past the screen's ${m.window.h}`);
          for (const b of m.buttons) if (!b.reachable) bad.push(`page ${i + 1}: "${b.text}" at ${Math.round(b.box.top)}-${Math.round(b.box.bottom)} takes no tap (screen ${m.window.h})`);
        }
        assert.ok(pages.at(-1).buttons.some((b) => /I'll do it/.test(b.text)), 'the last page has its accept');
        assert.deepEqual(bad, []);
        assert.deepEqual(errors, []);
      });
    }

    if (engine === 'chromium') {
      it('a computer keeps the source\'s spot: the list\'s top + 10', { timeout: 120_000 }, async (t) => {
        if (!br) { t.skip(`no ${engine}`); return; }
        const { pages, errors } = await walkCard(br.browser, `http://127.0.0.1:${server.port}`, { viewport: { width: 1280, height: 800 }, deviceScaleFactor: 1 });
        assert.ok(pages.length >= 1);
        for (const m of pages) assert.ok(Math.abs(m.card.top - (m.list.top + 10)) <= 1, `card ${m.card.top}, list ${m.list.top}`);
        assert.deepEqual(errors, []);
      });
    }
  });
}
