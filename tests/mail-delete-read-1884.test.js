/**
 * Report #1884 (I851): Delete all read mail, one button in the mail window (js/mail-delete-read.js; ours:
 * Glitch deleted a letter at a time). Unread letters and letters that still hold something always stay; the
 * site decides about letters from players, in one request (its route on a real database is in
 * tests/mail-inbox-web.test.js). Beside it, the save's list of letters: past 250 ever, each new letter was
 * lost as it came (js/mailbox.js keepLetters).
 *
 * Browser part: solo at 1440x900, Classic, and a phone at 402x812. Holds the browser lock. GRODDLE_SHOTS=<dir> for pictures.
 * Run: node --test tests/mail-delete-read-1884.test.js
 */
import assert from 'node:assert/strict';
import { after, before, describe, it } from 'node:test';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { page as fakePage } from './social-fake-dom.js';
import { MAIL_SWEEP_MAX, MAIL_SWEEP_TEXT, deleteReadMail, readMailSweep } from '../public/js/mail-delete-read.js?v=5bedb9a6';
import { MAILBOX_KEEP, createMailboxState, deleteMail, deliverMail, listMailboxMessages, normalizeMailboxState, readMail, unreadMailCount } from '../public/js/mailbox.js?v=4d3ac590';
import { letterRow } from '../public/js/player-mail.js?v=7bd91ab6';
import { createInventory } from '../public/js/inventory.js?v=f2b875a0';

const root = join(import.meta.dirname, '..');
let chromium = null;
try { await import('../tools/qa/playwright-env.mjs'); chromium = (await import('playwright')).chromium; } catch { /* no Playwright */ }

const hex = (n) => n.toString(16).padStart(16, '0');
/** A box: two read and empty, one read with an apple, one read with currants, one unread, one read parcel from a player. */
function box() {
  const s = createMailboxState();
  const add = (id, more = {}) => deliverMail(s, { id, sender: 'Amp', text: id, sentAt: 1, deliveryAt: 1, ...more });
  add('a', { read: true });
  add('b', { read: true, playerMail: hex(1) });
  add('apple', { read: true, attachment: { classTsid: 'apple', count: 1 }, express: false });
  add('coins', { read: true, currants: 25 });
  add('new');
  add('parcel', { read: true, playerMail: hex(2), currants: 5, ledger: `mail-${hex(2)}-c` });
  add('taken', { read: true, playerMail: hex(3), currants: 5, ledger: `mail-${hex(3)}-c`, attachmentsClaimed: true });
  return s;
}
const inbox = (s) => listMailboxMessages(s, { now: 10 });

describe('#1884 which letters go', () => {
  it('read ones with nothing left in them; unread ones and ones that hold something stay', () => {
    const sweep = readMailSweep(inbox(box()));
    assert.deepEqual(sweep.go.map((m) => m.id).sort(), ['a', 'b', 'taken']);
    assert.deepEqual([sweep.unread, sweep.holding], [1, 3]);
    assert.deepEqual(readMailSweep([{ id: 'x', read: true, outgoing: true }, { id: 'y', read: true, deleted: true }, null]).go, []);
    assert.equal(readMailSweep(Array.from({ length: 300 }, (_, i) => ({ id: String(i), read: true, attachmentsClaimed: true }))).go.length, MAIL_SWEEP_MAX);
  });

  it('asks with how many go, how many stay and why', () => {
    const go = (n) => Array.from({ length: n }, () => ({}));
    assert.equal(MAIL_SWEEP_TEXT.ask({ go: go(12), unread: 5, holding: 3 }, 2), '12 letters you have read go for good. 5 stay: you have not read them. 3 stay: they still hold something. Archived letters stay too.');
    assert.equal(MAIL_SWEEP_TEXT.ask({ go: go(1), unread: 1, holding: 1 }), '1 letter you have read goes for good. 1 stays: you have not read it. 1 stays: it still holds something.');
    assert.equal(MAIL_SWEEP_TEXT.ask({ go: go(2), unread: 0, holding: 0 }), '2 letters you have read go for good.');
    assert.doesNotMatch(JSON.stringify([...Object.values(MAIL_SWEEP_TEXT).filter((v) => typeof v === 'string'), MAIL_SWEEP_TEXT.done(3, 1)]), /[—–]/);
  });

  it('asks the site once about the letters from players, keeps what it keeps, and leaves what is no longer agreed', async () => {
    const s = box();
    const asked = [];
    const done = await deleteReadMail(['a', 'b', 'taken', 'new', 'apple'], {
      rows: () => inbox(s),
      site: async (rows) => { asked.push(rows.map((m) => m.id).sort()); return { ok: true, kept: ['taken'] }; },
      remove: (id) => deleteMail(s, id),
    });
    assert.deepEqual(asked, [['b', 'taken']]);
    assert.deepEqual([done.ok, done.deleted, done.kept], [true, 2, 1]);
    assert.deepEqual(inbox(s).map((m) => m.id).sort(), ['apple', 'coins', 'new', 'parcel', 'taken']);
  });

  it('no answer from the site (or no session): nothing is deleted', async () => {
    for (const site of [async () => ({ ok: false }), () => null]) {
      const s = box();
      const done = await deleteReadMail(['a', 'b'], { rows: () => inbox(s), site, remove: (id) => deleteMail(s, id) });
      assert.deepEqual([done.ok, done.deleted, done.text], [false, 0, MAIL_SWEEP_TEXT.offline]);
      assert.equal(inbox(s).length, 7);
    }
  });

  it('solo asks nobody', async () => {
    const s = createMailboxState();
    deliverMail(s, { id: 'a', text: 'x', read: true });
    const done = await deleteReadMail(['a'], { rows: () => listMailboxMessages(s), site: () => assert.fail('no post office in solo'), remove: (id) => deleteMail(s, id) });
    assert.equal(done.deleted, 1);
  });
});

describe('#1884 the player mail feature sends one request', () => {
  const saved = {};
  const calls = [];
  let answer = null;
  before(() => {
    Object.assign(saved, { document: globalThis.document, fetch: globalThis.fetch, boot: globalThis.GRODDLE_MP_BOOT, mail: globalThis.groddlePlayerMail });
    globalThis.document = fakePage().doc;
    globalThis.GRODDLE_MP_BOOT = { nonce: 'abcdef0123' };
    globalThis.fetch = async (url, init = {}) => {
      const path = String(url).replace(/^.*\/wp-json\/groddle\/v1\//, '');
      const body = init.body ? JSON.parse(init.body) : null;
      calls.push({ path, body });
      const out = path === 'mail/delete' ? answer(body.ids) : { letters: [], sent: [], receipts: [], deleted: [] };
      return new Response(JSON.stringify(out.json || out), { status: Number(out.status) || 200, headers: { 'content-type': 'application/json' } });
    };
  });
  after(() => {
    globalThis.document = saved.document;
    globalThis.fetch = saved.fetch;
    globalThis.GRODDLE_MP_BOOT = saved.boot;
    globalThis.groddlePlayerMail = saved.mail;
  });

  it('every id at once; the site\'s refusals are kept; a failure keeps them all', async () => {
    const engine = {
      mode: 'multiplayer', started: true, inv: createInventory(), pc: { currants: 0 }, mailMessages: () => [], deliverMail: (row) => row, recordSentMail: (row) => row,
      mailMarksChanged() {}, query: () => true, save() {}, setData() {}, toast() {}, pushActivity() {}, playSound() {}, updateHud() {}, refreshPack() {},
    };
    const { playerMailFeature } = await import('../public/js/features/player-mail-feature.js?fresh=1884');
    playerMailFeature.init(engine);
    playerMailFeature.onTick(16, 0, engine);
    await globalThis.groddlePlayerMail.sync();
    const rows = Array.from({ length: 180 }, (_, i) => ({ ...letterRow({ id: hex(i + 1), box: 'in', from: { id: 7, name: 'Ada' }, text: 'x', at: 1, sent: 1 }), read: true }));
    answer = (ids) => ({ status: 'deleted', deleted: ids.slice(1), refused: [{ id: ids[0], why: 'attached', text: 'x' }], unread: 0 });
    const r = await playerMailFeature.mailDeleteRead(rows, engine);
    assert.deepEqual(calls.filter((c) => c.path === 'mail/delete').map((c) => c.body.ids.length), [180]);
    assert.deepEqual([r.ok, r.kept], [true, [rows[0].id]]);
    for (const bad of [() => ({ status: 500, json: { message: 'no' } }), () => ({ ok: true })]) {
      answer = bad;
      const f = await playerMailFeature.mailDeleteRead(rows, engine);
      assert.equal(f.ok, false);
      assert.equal(f.text, MAIL_SWEEP_TEXT.offline);
    }
  });
});

describe('#1884 a mailbox past 250 letters ever takes the next one', () => {
  it('the oldest deleted, sent and read letters make room; one that holds something never goes', () => {
    const s = createMailboxState();
    deliverMail(s, { id: 'gift', text: 'gift', currants: 5, sentAt: 1, deliveryAt: 1 });
    readMail(s, 'gift', 10);
    deleteMail(s, 'gift');
    for (let i = 0; i < 400; i += 1) {
      const row = deliverMail(s, { text: `t${i}`, sentAt: i + 2, deliveryAt: i + 2 });
      if (i < 200) deleteMail(s, row.id);
      else if (i < 380) readMail(s, row.id, 1e6);
    }
    const n = normalizeMailboxState(s);
    assert.equal(n.messages.length, MAILBOX_KEEP);
    assert.ok(n.messages.some((m) => m.id === 'gift'), 'what is in it is never lost');
    const shown = listMailboxMessages(s, { now: 1e6 });
    assert.equal(shown.length, 200, 'every letter not deleted');
    assert.equal(shown[0].text, 't399');
    assert.equal(unreadMailCount(s, 1e6), 20);
    assert.equal(new Set(n.messages.map((m) => m.id)).size, MAILBOX_KEEP, 'each id once');
  });
  it('unread letters go last, and 300 that all hold something all stay', () => {
    const seed = Array.from({ length: 260 }, (_, i) => ({ id: `m${i}`, text: 'x', read: i >= 10 }));
    const kept = normalizeMailboxState({ messages: seed }).messages;
    assert.equal(kept.filter((m) => !m.read).length, 10);
    assert.equal(kept.at(-1).id, 'm259');
    assert.equal(normalizeMailboxState({ messages: Array.from({ length: 300 }, (_, i) => ({ id: `g${i}`, currants: 1 })) }).messages.length, 300);
  });
});

describe('#1884 the button in the mail window', { skip: !chromium && 'no Playwright' }, () => {
  const h = {};
  before(async () => {
    const { openBrowser } = await import('../tools/qa/browser.mjs');
    const { startServer } = await import('../tools/qa/serve.mjs');
    h.server = await startServer({ root: join(root, 'public') });
    h.chrome = await openBrowser({ label: 'mail-delete-read-1884', waitMs: 30 * 60_000 });
  });
  after(async () => {
    await h.chrome?.close();
    await h.server?.stop();
  });

  for (const [name, ui, opts] of [
    ['Modern', 'modern', { viewport: { width: 1440, height: 900 } }],
    ['Classic', 'classic', { viewport: { width: 1440, height: 900 } }],
    ['a phone', 'modern', { viewport: { width: 402, height: 812 }, hasTouch: true, isMobile: true }],
    ['a phone held sideways', 'modern', { viewport: { width: 812, height: 402 }, hasTouch: true, isMobile: true }],
  ]) {
    it(`${name}: asks once, Keep them keeps them, Delete them leaves the unread and the full`, { timeout: 150_000 }, async () => {
      const ctx = await h.chrome.browser.newContext({ deviceScaleFactor: 1, ...opts });
      await ctx.addInitScript(() => { try { localStorage.setItem('groddle-play-device', 'qa-game'); } catch { /* no storage */ } });
      const page = await ctx.newPage();
      page.setDefaultTimeout(15_000);
      const shot = async (n) => { if (process.env.GRODDLE_SHOTS) await page.screenshot({ path: join(process.env.GRODDLE_SHOTS, `mail-${name.replace(/\W+/g, '-')}-${n}.png`) }); };
      await page.goto(`http://127.0.0.1:${h.server.address().port}/play/?autostart=1&fresh=1&resetgame=1&questoffer=off&hstip=0&ui=${ui}&homedemo=owned&seasondate=2026-11-05`);
      await page.waitForFunction(() => !document.body.classList.contains('is-booting') && document.getElementById('overlay')?.classList.contains('hidden'), null, { timeout: 60_000 });
      await page.waitForTimeout(1500);
      const state = () => page.evaluate(() => ({
        rows: [...document.querySelectorAll('#mail-list .mail-row')].map((r) => r.innerText.replace(/\s+/g, ' ')),
        button: document.querySelector('#mail-list [data-mail-sweep]')?.textContent || '',
        ask: document.querySelector('#quest-dialogue:not([hidden]) .quest-dialogue-card')?.innerText || '',
        focus: document.activeElement?.className || '',
      }));
      const press = (text) => page.locator('#quest-dialogue button', { hasText: text }).first().click();
      await page.evaluate(() => document.getElementById('mail-btn').click());
      await page.waitForFunction(() => !document.getElementById('mail-panel')?.hidden);
      assert.equal((await state()).button, '', 'no button until a letter could go');
      // Letters to the companions bring answers a few seconds later: empty letters.
      for (let i = 0; i < 3; i += 1) {
        await page.click('#mail-compose-btn');
        await page.fill('#mail-panel .mail-compose-form textarea', `Hello ${i}`);
        await page.locator('#mail-panel .mail-compose-form button[type="submit"]').click();
        await page.waitForTimeout(200);
      }
      await page.waitForTimeout(8500);
      await page.click('[data-mail-folder="inbox"]');
      assert.equal((await state()).rows.length, 5, 'three answers and the two welcome letters');
      for (const at of [1, 2, 3]) await page.locator('#mail-list .mail-row').nth(at).click();
      const s1 = await state();
      assert.equal(s1.button, 'Delete all read mail');
      await shot('1-button');
      await page.click('#mail-list [data-mail-sweep]');
      await page.waitForTimeout(400);
      const s2 = await state();
      assert.match(s2.ask, /2 letters you have read go for good\. 2 stay: you have not read them\. 1 stays: it still holds something\./);
      await shot('2-ask');
      await press('Keep them');
      await page.waitForTimeout(300);
      assert.equal((await state()).rows.length, 5);
      await page.click('#mail-list [data-mail-sweep]');
      await press('Delete them');
      await page.waitForTimeout(500);
      const s3 = await state();
      assert.equal(s3.rows.length, 3);
      assert.equal(s3.button, '');
      assert.match(s3.focus, /mail-row/);
      assert.equal(await page.evaluate(() => document.querySelector('canvas[data-mail-sweep]')?.dataset.mailSweep), '2:0');
      await shot('3-after');
      await ctx.close();
    });
  }
});
