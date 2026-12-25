/**
 * Report #1294: deleting a letter in the mail window jumped back to the top letter, opened it and
 * marked it read, so a player deleting from the bottom of a long list kept losing their place. The
 * Delete and Archive buttons cleared the open letter and renderMailboxPanel fell back to rows[0],
 * whose reader marks it read (readMail). Opening the window did the same to the top letter.
 *
 * Glitch: after a delete the window went back to the inbox list with its scroll kept, nothing open,
 * nothing marked read (MailReadUI.as 618-620, MailDialog.as removeStatus 267-268 showInbox(true),
 * MailInboxUI.as show 119-123 with reset_scroller false); opening it showed the list with nothing
 * open (MailDialog.as showState 312-326). Glitch asked "Are you sure?" before a delete; this window
 * does not (letters go in bulk here).
 *
 * Now: no letter opens by itself, the list keeps its scroll when it is drawn again, and after a Delete
 * or Archive the focus is on the row that took the letter's place (Up, Down, Home and End step the
 * focus through the rows, Enter opens one). That row shows the focus ring after a mouse press too
 * (.is-place). A letter opened is read before its row and the unread count are drawn, so its dot and
 * the count change as it opens (they waited for the next redraw).
 *
 * Browser part: 1687x967, solo, 8 letters (homedemo=owned, maildemo=auction, mailauctions=6), the list
 * cut to 220px so it scrolls; delete the last letter, then a middle one. Holds the browser lock. GRODDLE_SHOTS=<dir> for pictures.
 * Run: node --test tests/mail-delete-keeps-place-1294.test.js
 */
import assert from 'node:assert/strict';
import { after, before, describe, it } from 'node:test';
import { join } from 'node:path';
import { readFileSync } from 'node:fs';

const root = join(import.meta.dirname, '..');
const game = readFileSync(join(root, 'public/game.js'), 'utf8');
let chromium = null;
try { await import('../tools/qa/playwright-env.mjs'); chromium = (await import('playwright')).chromium; } catch { /* no Playwright */ }

/** A top-level function's source, to its closing brace at column 0. */
function fn(src, name) {
  const start = src.search(new RegExp(`\\nfunction ${name}\\(`));
  assert.ok(start >= 0, name);
  return src.slice(start, src.indexOf('\n}\n', start) + 2);
}

describe('#1294 the mail list keeps its place (source)', () => {
  it('no letter opens by itself: the open letter falls back to none, never rows[0]', () => {
    const panel = fn(game, 'renderMailboxPanel');
    assert.doesNotMatch(panel, /mailboxSelectedId = rows\[0\]/);
    assert.match(panel, /if \(!rows\.some\(\(message\) => message\.id === mailboxSelectedId\)\) mailboxSelectedId = null;/);
    assert.match(panel, /list\.scrollTop = scrollTop;/, 'the scroll is kept when the list is drawn again');
  });
  it('the letter opened is read before the list and its unread count are drawn', () => {
    const panel = fn(game, 'renderMailboxPanel');
    const read = panel.indexOf('markMailRead(');
    assert.ok(read > 0 && read < panel.indexOf('mailMeta.textContent') && read < panel.indexOf('for (const message of rows)'));
    const css = readFileSync(join(root, 'public/style.css'), 'utf8');
    assert.match(css, /\.mail-row\.is-place:focus \{ outline: 2px solid var\(--focus\); outline-offset: -2px; \}/, 'the row left focused shows the ring');
  });
  it('Delete and Archive leave the list at the removed letter\'s row', () => {
    const reader = fn(game, 'renderMailboxReader');
    assert.match(reader, /renderMailboxPanel\(\{ focusAt: at < 0 \? null : at \}\);/);
    assert.match(reader, /\[data-mail-archive\][\s\S]*?leaveList\(\(\) => archiveMail\(/);
    assert.match(reader, /\[data-mail-delete\][\s\S]*?leaveList\(\(\) => deleteMail\(/);
  });
});

describe('#1294 deleting letters in the browser (1687x967, 8 letters)', { skip: !chromium && 'no Playwright' }, () => {
  const h = {};
  before(async () => {
    const { openBrowser } = await import('../tools/qa/browser.mjs');
    const { startServer } = await import('../tools/qa/serve.mjs');
    h.server = await startServer({ root: join(root, 'public') });
    h.chrome = await openBrowser({ label: 'mail-delete-keeps-place-1294', waitMs: 30 * 60_000 });
    h.ctx = await h.chrome.browser.newContext({ viewport: { width: 1687, height: 967 }, deviceScaleFactor: 1 });
    await h.ctx.addInitScript(() => { try { localStorage.setItem('groddle-play-device', 'qa-game'); } catch { /* no storage */ } });
    h.page = await h.ctx.newPage();
    h.page.setDefaultTimeout(15000);
  });
  after(async () => {
    await h.ctx?.close().catch(() => {});
    await h.chrome?.close();
    await h.server?.stop();
  });

  it('opens on the list with nothing read; a delete keeps the scroll, opens nothing and leaves the focus in its row', { timeout: 150_000 }, async () => {
    const page = h.page;
    const shots = process.env.GRODDLE_SHOTS;
    await page.goto(`http://127.0.0.1:${h.server.address().port}/play/?autostart=1&fresh=1&resetgame=1&questoffer=off&hstip=0&homedemo=owned&maildemo=auction&mailauctions=6&seasondate=2026-11-05`);
    await page.waitForFunction(() => !document.body.classList.contains('is-booting') && document.getElementById('overlay')?.classList.contains('hidden'), null, { timeout: 60_000 });
    await page.waitForTimeout(2500);
    await page.evaluate(() => { for (const b of document.querySelectorAll('button')) if (['Got it', 'OK'].includes(b.textContent.trim()) && b.offsetParent) b.click(); });
    await page.click('#mail-btn');
    await page.waitForFunction(() => !document.getElementById('mail-panel')?.hidden);
    const state = () => page.evaluate(() => {
      const rows = [...document.querySelectorAll('#mail-list .mail-row')];
      const list = document.getElementById('mail-list');
      return {
        n: rows.length,
        ids: rows.map((r) => r.dataset.mailId),
        selected: rows.findIndex((r) => r.classList.contains('is-selected')),
        unread: rows.map((r) => (r.classList.contains('is-unread') ? 1 : 0)).join(''),
        scrollTop: Math.round(list.scrollTop),
        scrollMax: Math.round(list.scrollHeight - list.clientHeight),
        focus: rows.indexOf(document.activeElement),
        reader: document.getElementById('mail-reader').innerText,
        unreadCount: Number(document.getElementById('mail-unread-badge')?.textContent),
        footer: Number(/(\d+) unread/.exec(document.getElementById('mail-meta')?.textContent || '')?.[1]),
        ring: (() => {
          const row = rows.includes(document.activeElement) ? document.activeElement : null;
          if (!row) return '';
          const cs = getComputedStyle(row);
          return `${cs.outlineStyle} ${cs.outlineWidth}`;
        })(),
      };
    });

    const s0 = await state();
    assert.equal(s0.n, 8, 'eight letters');
    assert.equal(s0.selected, -1, 'opening the window opens no letter');
    assert.match(s0.reader, /No message selected/);
    assert.equal(s0.unreadCount, 8, 'and marks none read');
    assert.equal(s0.footer, 8);

    // The last letter, from the bottom of the list. The eight fit at this size, so the list is cut to
    // 220px to scroll as the player's longer inbox did (the trace's repro).
    await page.evaluate(() => { const l = document.getElementById('mail-list'); l.style.maxHeight = '220px'; l.scrollTop = l.scrollHeight; });
    await page.locator('#mail-list .mail-row').last().click();
    const s1 = await state();
    assert.equal(s1.selected, 7, 'the last letter is open');
    assert.equal(s1.focus, 7, 'its row keeps the focus when the list is drawn again');
    assert.ok(s1.scrollTop > 0 && s1.scrollTop === s1.scrollMax, `the list stays at the bottom (${s1.scrollTop}/${s1.scrollMax})`);
    assert.equal(s1.unreadCount, 7, 'only the opened letter is read');
    assert.equal(s1.unread, '11111110', 'its dot goes as it opens, not at the next redraw');
    assert.equal(s1.footer, 7, 'and the count under the list says so at once');
    if (shots) await page.screenshot({ path: join(shots, '1-last-open.png') });

    await page.click('#mail-reader [data-mail-delete]');
    // Long enough for the save and the mail sync to draw the list again: the mark stays.
    await page.waitForTimeout(1500);
    const s2 = await state();
    assert.equal(s2.n, 7);
    assert.ok(!s2.ids.includes(s1.ids[7]), 'the last letter is gone');
    assert.equal(s2.selected, -1, 'no letter opens in its place (not the top one)');
    assert.match(s2.reader, /No message selected/);
    assert.equal(s2.unread, '1111111', 'the top letter is not marked read');
    assert.equal(s2.unreadCount, 7);
    assert.equal(s2.footer, 7);
    assert.equal(s2.ring, 'solid 2px', 'the focused row shows the focus ring after a mouse press on Delete');
    const modern = await page.evaluate(() => {
      const was = document.documentElement.dataset.ui;
      document.documentElement.dataset.ui = 'modern';
      const cs = getComputedStyle(document.activeElement);
      const ring = `${cs.outlineStyle} ${cs.outlineWidth}`;
      if (was == null) delete document.documentElement.dataset.ui; else document.documentElement.dataset.ui = was;
      return ring;
    });
    assert.equal(modern, 'solid 2px', 'in the Modern look too');
    assert.ok(s2.scrollTop > 0 && s2.scrollTop === s2.scrollMax, `the list is still at the bottom (${s2.scrollTop}/${s2.scrollMax})`);
    assert.equal(s2.focus, 6, 'the focus is on the new last row');
    if (shots) await page.screenshot({ path: join(shots, '2-after-delete-last.png') });

    // The keys step from there: up three rows, open it with Enter, delete it.
    for (let k = 0; k < 3; k++) await page.keyboard.press('ArrowUp');
    assert.equal((await state()).focus, 3, 'Up steps the focus through the rows');
    assert.equal((await state()).selected, -1, 'without opening them');
    await page.keyboard.press('Enter');
    const s3 = await state();
    assert.equal(s3.selected, 3, 'Enter opens the focused letter');
    assert.equal(s3.focus, 3);
    assert.equal(s3.unreadCount, 6, 'that letter is read');
    assert.equal(s3.unread, '1110111', 'its dot goes as it opens');
    assert.equal(s3.footer, 6);
    await page.click('#mail-reader [data-mail-delete]');
    await page.waitForTimeout(200);
    const s4 = await state();
    assert.equal(s4.n, 6);
    assert.deepEqual(s4.ids, s3.ids.filter((_, i) => i !== 3), 'the middle letter is gone, the rest in order');
    assert.equal(s4.selected, -1, 'nothing opens');
    assert.equal(s4.unread, '111111', 'nothing else is marked read');
    assert.equal(s4.unreadCount, 6);
    assert.equal(s4.footer, 6);
    assert.equal(s4.ring, 'solid 2px', 'the focused row is marked');
    assert.equal(s4.focus, 3, 'the focus is on the row that took its place');
    assert.equal(s4.ids[3], s3.ids[4]);
    assert.equal(s4.scrollTop, Math.min(s3.scrollTop, s4.scrollMax), `the scroll is kept (${s3.scrollTop} -> ${s4.scrollTop})`);
    assert.ok(s4.scrollTop > 0, 'not back at the top');
    await page.keyboard.press('ArrowDown');
    assert.equal((await state()).focus, 4, 'Down goes on from there');
    if (shots) await page.screenshot({ path: join(shots, '3-after-delete-middle.png') });
  });
});
