/**
 * Get Info (#812) review: the Info button must not break the vendor's Buy pop-up in Modern. The pane is a
 * two-column grid (the picture, then the words: style.css `#vendor-panel .vendor-detail.count-pop`
 * 44px 1fr); an Info button placed as its own grid child took the words' column and pushed the item's
 * text into the 44 px one, a word a line, with the count controls stacked down the side. The button lives
 * in the words' column now. The "You made N" screen gets the Info button too (MakingCompleteUI.as 256
 * opened the product's card from its own Info).
 * Run: node --test tests/item-info-buy-pane.test.js (GRODDLE_TEST_PURE=1: no browser)
 */
import { after, before, describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');
const game = readFileSync(join(root, 'public/game.js'), 'utf8');
let playwright = null;
try { await import('../tools/qa/playwright-env.mjs'); playwright = await import('playwright'); } catch { /* no Playwright */ }

describe('Get Info: where the Info buttons sit', () => {
  it('the Buy pane\'s Info is inside the words\' column, not a grid child of its own', () => {
    const a = game.indexOf('<div class="vendor-detail-icon"><img src="${itemIconUrl(vendorSelected)}"');
    const b = game.indexOf('<div class="qty-row">', a);
    const pane = game.slice(a, b);
    const body = pane.indexOf('<div class="vendor-detail-body">');
    const info = pane.indexOf("itemInfoButtonHtml(vendorSelected, 'vendor-detail-info')");
    assert.ok(body > 0 && info > body, 'the Info button comes after the body opens');
  });
  it('the "You made N" screen has an Info button for the product', () => {
    const fn = game.slice(game.indexOf('function showMakeResult('), game.indexOf('playMachineHandOver(resEl'));
    assert.match(fn, /itemInfoButtonHtml\(outId, 'mr-info'\)/);
  });
});

const LOCK_WAIT_MS = 30 * 60_000;
describe('Get Info: the Modern Buy pop-up keeps its text column (1669x953)', { skip: (!playwright && 'no playwright') || (process.env.GRODDLE_TEST_PURE === '1' && 'GRODDLE_TEST_PURE') }, () => {
  let br = null;
  let server = null;
  before(async () => {
    const { openBrowser } = await import('../tools/qa/browser.mjs');
    const { startServer } = await import('../tools/qa/serve.mjs');
    server = await startServer({ root: join(root, 'public') });
    try { br = await openBrowser({ label: 'item-info buy pane test', waitMs: LOCK_WAIT_MS }); } catch (e) { console.error(`no chromium: ${e.message}`); }
  }, { timeout: LOCK_WAIT_MS + 60_000 });
  after(async () => {
    await br?.close();
    await server?.stop();
  });
  it('the item\'s words get the column beside the picture, and the count controls stay on one row', { timeout: 180_000 }, async (t) => {
    if (!br) { t.skip('no chromium'); return; }
    const ctx = await br.browser.newContext({ viewport: { width: 1669, height: 953 } });
    const page = await ctx.newPage();
    const base = `http://127.0.0.1:${server.port ?? server.address().port}`;
    await page.goto(`${base}/play/?autostart=1&fresh=1&resetgame=1&questoffer=off&awardautoclose=1&hstip=0&ui=modern`);
    await page.waitForFunction(() => window.groddleQA?.snapshot?.()?.interactables?.length, null, { timeout: 90_000 });
    await page.waitForTimeout(2500);
    const snap = () => page.evaluate(() => window.groddleQA.snapshot());
    let s = await snap();
    const v = s.interactables.find((i) => /street_spirit|vendor/.test(i.classId));
    assert.ok(v, 'the starter street has its vendor');
    for (let k = 0; k < 60; k++) {
      s = await snap();
      const dx = v.x - s.player.x;
      if (Math.abs(dx) < 40) break;
      const key = dx > 0 ? 'd' : 'a';
      await page.keyboard.down(key); await page.waitForTimeout(Math.min(400, Math.abs(dx) * 1.2)); await page.keyboard.up(key);
    }
    s = await snap();
    const live = s.interactables.find((i) => i.classId === v.classId);
    await page.mouse.click(live.page.x, live.page.y);
    await page.waitForTimeout(700);
    if (!(await page.evaluate(() => document.querySelectorAll('#verb-menu-list button').length))) {
      await page.keyboard.press('e');
      await page.waitForTimeout(700);
      await page.evaluate(() => { const box = document.getElementById('enter-chooser'); if (box && !box.hidden) [...box.querySelectorAll('.feed-picker-choice[data-kind]')].find((b) => /spirit|vendor|groc/i.test(b.textContent + b.dataset.classId))?.click(); });
      await page.waitForTimeout(500);
    }
    const m = await page.evaluate(async () => {
      [...document.querySelectorAll('#verb-menu-list button, #verb-menu button')].find((el) => /browse|buy|goods/i.test(el.textContent))?.click();
      await new Promise((r) => setTimeout(r, 800));
      document.querySelector('#vendor-list [data-vendor-item]')?.click();
      await new Promise((r) => setTimeout(r, 600));
      const d = document.getElementById('vendor-detail');
      const body = d?.querySelector('.vendor-detail-body');
      const icon = d?.querySelector('.vendor-detail-icon');
      if (!body || !icon) return null;
      const rb = body.getBoundingClientRect();
      const ri = icon.getBoundingClientRect();
      const btns = [...d.querySelectorAll('.qty-row [data-vq], .qty-row [data-vq-val]')].map((e) => e.getBoundingClientRect().top);
      return {
        pop: d.classList.contains('count-pop'),
        bodyWidth: rb.width,
        paneWidth: d.getBoundingClientRect().width,
        besideIcon: rb.left >= ri.right - 1,
        infoInBody: Boolean(body.querySelector('.vendor-detail-info')),
        countRowSpread: btns.length ? Math.max(...btns) - Math.min(...btns) : 999,
      };
    });
    console.log(JSON.stringify(m));
    await ctx.close();
    assert.ok(m, 'the Buy pane opened');
    assert.ok(m.infoInBody, 'Info sits in the words\' column');
    assert.ok(m.besideIcon, 'the words sit beside the picture');
    assert.ok(m.bodyWidth > m.paneWidth * 0.6, `the words' column is ${Math.round(m.bodyWidth)} px of ${Math.round(m.paneWidth)}`);
    assert.ok(m.countRowSpread < 8, `the count controls share a row (tops differ by ${Math.round(m.countRowSpread)} px)`);
  });
});
