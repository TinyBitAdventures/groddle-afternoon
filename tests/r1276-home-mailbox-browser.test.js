/**
 * #1276 in Chrome: on your home street with mail waiting the Mailbox plays the street's has_mail wobble
 * (js/mailbox-art.js; it was one still frame). The node half: tests/r1276-home-mailbox-wiggle.test.js.
 *
 * Run: GRODDLE_BROWSER_LOCK=$HOME/.cache/groddle/locks/browser node --test tests/r1276-home-mailbox-browser.test.js
 *   (holds the browser lock itself, under 55 s).
 */
import assert from 'node:assert/strict';
import { after, before, describe, it } from 'node:test';
import { join } from 'node:path';

const root = join(import.meta.dirname, '..');
let chromium = null;
try { await import('../tools/qa/playwright-env.mjs?v=00000000'); chromium = (await import('playwright')).chromium; } catch { /* no Playwright */ }

describe('#1276 the home Mailbox wobbles while mail waits', { skip: !chromium && 'no Playwright' }, () => {
  const h = {};
  before(async () => {
    const { openBrowser } = await import('../tools/qa/browser.mjs?v=00000000');
    const { startServer } = await import('../tools/qa/serve.mjs?v=00000000');
    h.server = await startServer({ root: join(root, 'public') });
    h.chrome = await openBrowser({ label: 'home-mailbox-1276', waitMs: 30 * 60_000 });
    h.kill = setTimeout(() => h.chrome.close(), 54_000);
    h.ctx = await h.chrome.browser.newContext({ viewport: { width: 1352, height: 802 }, deviceScaleFactor: 1 });
    await h.ctx.addInitScript(() => { try { localStorage.setItem('groddle-play-device', 'qa-game'); } catch { /* no storage */ } });
    h.page = await h.ctx.newPage();
    h.page.setDefaultTimeout(20_000);
  });
  after(async () => {
    clearTimeout(h.kill);
    await h.ctx?.close().catch(() => {});
    await h.chrome?.close();
    await h.server?.stop();
  });

  it('the has_mail clip plays', { timeout: 50_000 }, async () => {
    await h.page.goto(`http://127.0.0.1:${h.server.address().port}/play/?autostart=1&fresh=1&resetgame=1&questoffer=off&hstip=0&prompt=off&homedemo=home&seasondate=2026-07-01`);
    await h.page.waitForFunction(() => !document.body.classList.contains('is-booting') && document.getElementById('overlay')?.classList.contains('hidden') && globalThis.groddleQA?.drawnArt('mailbox-left-').length);
    // Step clear of the Mailbox so it shows alone.
    await h.page.evaluate(() => { const q = globalThis.groddleQA; const p = q.snapshot().player; q.placeAvatar(p.x + 260, p.y - 20); });
    await h.page.waitForTimeout(1500);
    const art = await h.page.evaluate(() => ({
      unread: Number(document.getElementById('mail-unread-badge')?.textContent) || 0,
      boxes: globalThis.groddleQA.drawnArt('mailbox').map((a) => ({ url: a.url.split('/').pop(), b: a.bounds })),
    }));
    assert.ok(art.unread > 0, 'a fresh home has mail waiting');
    assert.ok(art.boxes.length >= 1);
    assert.ok(art.boxes.every((a) => a.url === 'mailbox-left-has-mail.webp'), JSON.stringify(art.boxes.map((a) => a.url)));
    // It moves: the box's pictures differ across a wobble.
    const b = art.boxes[art.boxes.length - 1].b;
    const clip = { x: b.x - 10, y: b.y - 10, width: b.width + 20, height: b.height + 20 };
    const shots = [];
    for (let i = 0; i < 6; i++) {
      shots.push((await h.page.screenshot({ clip })).toString('base64'));
      await h.page.waitForTimeout(250);
    }
    assert.ok(new Set(shots).size >= 3, `the Mailbox wobbles (${new Set(shots).size} different pictures of 6)`);
  });
});
