/**
 * W144 (chat 2026-12-25): on the day the Incantations are today's Feat, the Feat window kept what to say at the very
 * bottom, under the boards, as "The Last Feat Replay"; a player could not find it and others copied the lines from
 * Global. That day the lines come first, and a button puts the next one in Local chat's box, whatever chat is open.
 * Checked online with two players: online-smoke's rig, today's Feat made the Incantations.
 * Run: node --test tests/feat-lines-first-w144.test.js
 */
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { after, before, describe, it } from 'node:test';

const PUBLIC = join(import.meta.dirname, '..', 'public');
let chromium = null;
try { await import('../tools/qa/playwright-env.mjs'); chromium = (await import('playwright')).chromium; } catch { /* no Playwright */ }

it('the button is for Local, whatever chat is open, and says nothing by itself', () => {
  const game = readFileSync(join(PUBLIC, 'game.js'), 'utf8');
  const put = game.slice(game.indexOf('function putFeatLine()'), game.indexOf('function renderFeatPanel()'));
  assert.ok(put.indexOf("socialDrawer?.select('local')") > 0 && put.indexOf("select('local')") < put.indexOf('input.value ='));
  assert.doesNotMatch(put, /sayLocalChat|submitIncantation/);
});

describe('the Feat window', { skip: !chromium && 'no Playwright' }, () => {
  const h = {};
  before(async () => {
    const { openBrowser } = await import('../tools/qa/browser.mjs');
    const { startServer } = await import('../tools/qa/serve.mjs');
    h.server = await startServer({ root: PUBLIC });
    h.chrome = await openBrowser({ label: 'feat-lines-first', waitMs: 30 * 60_000 });
  }, { timeout: 31 * 60_000 });
  after(async () => { await h.chrome?.close(); await h.server?.stop(); });
  const look = async (feat) => {
    const page = await (await h.chrome.browser.newContext({ viewport: { width: 1280, height: 800 } })).newPage();
    await page.goto(`http://127.0.0.1:${h.server.address().port}/play/?autostart=1&fresh=1&resetgame=1&questoffer=off&seasonnotice=off&featboarddemo=12&featboardfeat=${feat}`, { timeout: 120_000 });
    await page.waitForSelector(`#feat-panel [data-feat="${feat}"]`, { state: 'attached', timeout: 60_000 });
    await page.waitForTimeout(2500);
    if (await page.evaluate(() => document.getElementById('feat-panel').hidden)) await page.keyboard.press('h');
    await page.waitForSelector('#feat-panel:not([hidden]) #feat-chain', { timeout: 10_000 });
    await page.waitForTimeout(800);
    const got = await page.evaluate(() => {
      const top = (s) => document.querySelector(`#feat-panel ${s}`).getBoundingClientRect().top;
      const say = document.getElementById('feat-say');
      return { kicker: document.getElementById('feat-kicker').textContent, linesFirst: top('#feat-chain') < top('#solo-feats'), say: say.hidden ? null : say.textContent };
    });
    await page.close();
    return got;
  };
  it("the Incantations today: the lines first, with the next line's button", { timeout: 200_000 }, async () => {
    assert.deepEqual(await look('makeup_feat_redux'), { kicker: "TODAY'S FEAT", linesFirst: true, say: 'Put line 1 in Local chat' });
  });
  it('any other Feat: today first, the chain below as the replay it is', { timeout: 200_000 }, async () => {
    assert.deepEqual(await look('animal_love'), { kicker: 'THE LAST FEAT REPLAY', linesFirst: false, say: null });
  });
});
