/**
 * #904 (iPhone, 430x873): on a street project, the Contribute rows for items you don't have (their
 * buttons greyed out) and the locked work rows ("opens after the earlier steps") did nothing and said
 * nothing on a tap. The only word was a hover tooltip a phone never shows (root R60): a `disabled`
 * button takes no tap at all.
 *
 * Now (js/ui/why-off.js, features/street-jobs-feature.js renderPanel and qtyPicker): a step you can't
 * give to keeps its buttons tappable (aria-disabled with the reason as their description), and a tap on
 * them or anywhere on the row says why in the row, in a live region: "You have no Pungent Sunrises to
 * give. This step needs 2 more." / "This step opens once the steps above it are done."
 *
 * WebKit (Safari's engine, R52) in an iPhone 15 Pro context at 430 x 873, touch, as the report came in:
 * Jonna Jinx's Garden Pique-Nique (job 432, phase 3), the board window open (&jobopen=1).
 * Holds the browser lock (GRODDLE_BROWSER_LOCK).
 * Run: node --test tests/project-ask-why-904.test.js
 */
import assert from 'node:assert/strict';
import { after, before, describe, it } from 'node:test';
import { join } from 'node:path';

const root = join(import.meta.dirname, '..');
let devices = null;
try { await import('../tools/qa/playwright-env.mjs'); devices = (await import('playwright')).devices; } catch { /* no Playwright */ }

const PLAY = '/play/?autostart=1&fresh=1&resetgame=1&questoffer=off&awardautoclose=1&hstip=0&seasonnotice=off'
  + '&streetdemo=GA55645B8O528MI&streetx=5733&streety=894&jobdemo=432&jobphase=3&jobopen=1';
const PANEL = '#street-job-panel';

describe('#904 a project row you cannot give to says why on a tap (phone, WebKit)', { skip: !devices && 'no Playwright' }, () => {
  const h = {};
  before(async () => {
    const { openBrowser } = await import('../tools/qa/browser.mjs');
    const { startServer } = await import('../tools/qa/serve.mjs');
    h.server = await startServer({ root: join(root, 'public') });
    h.base = `http://127.0.0.1:${h.server.address().port}`;
    h.chrome = await openBrowser({ engine: 'webkit', label: 'project-ask-why-904', waitMs: 30 * 60_000 });
    h.ctx = await h.chrome.browser.newContext({ ...devices['iPhone 15 Pro'], viewport: { width: 430, height: 873 }, reducedMotion: 'reduce' });
    await h.ctx.addInitScript(() => { try { localStorage.setItem('groddle-play-device', 'qa-game'); } catch { /* no storage */ } });
    h.page = await h.ctx.newPage();
    h.page.setDefaultTimeout(15000);
    h.errors = [];
    h.page.on('pageerror', (e) => h.errors.push(String(e.message || e)));
    await h.page.goto(`${h.base}${PLAY}`);
    await h.page.waitForSelector(`${PANEL}:not([hidden]) li.sj-req`, { timeout: 60_000 });
    await h.page.waitForTimeout(400);
    // The player opened this window with a tap on the board's bubble; here it opened by itself, so one
    // tap on its title first: WebKit sends no click for the very first tap of a fresh page (the game's
    // sound wakes on that gesture), which is not what this test is about.
    const title = await h.page.locator(`${PANEL} [data-sj-title]`).boundingBox();
    await h.page.touchscreen.tap(title.x + 10, title.y + title.height / 2);
    await h.page.waitForTimeout(800);
  });
  after(async () => {
    await h.ctx?.close().catch(() => {});
    await h.chrome?.close();
    await h.server?.stop?.();
  });

  /** A finger tap at the middle of `sel` (inside row `row`), scrolled into view first. */
  const tapIn = async (row, sel) => {
    const target = sel ? row.locator(sel).first() : row.locator('b').first();
    await target.scrollIntoViewIfNeeded();
    const box = await target.boundingBox();
    assert.ok(box, `${sel || 'the title'} has a box`);
    await h.page.touchscreen.tap(box.x + box.width / 2, box.y + box.height / 2);
    await h.page.waitForTimeout(250);
  };
  const saidNow = (row) => row.evaluate((li) => {
    const n = li.querySelector('[data-sj-why]');
    return n && !n.hidden && n.offsetParent ? { text: n.textContent.trim(), role: n.getAttribute('role') } : null;
  });
  // WebKit sends a tap's click a little after the touch ends: give it up to 2 s.
  const said = async (row, wait = true) => {
    for (let i = 0; wait && i < 20; i += 1) {
      const s = await saidNow(row);
      if (s) return s;
      await h.page.waitForTimeout(100);
    }
    return saidNow(row);
  };

  it('an item you have none of: the greyed Contribute says why on a tap, and the button is still a button', async () => {
    const row = h.page.locator(`${PANEL} li.sj-req:not(.is-locked):not(.is-done)`, { has: h.page.locator('[data-sj-act="give"]') }).first();
    const name = (await row.locator('b').first().textContent()).replace(/^Contribute\s+/, '').trim();
    assert.equal(await said(row, false), null, 'nothing said before the tap');
    const btn = await row.locator('[data-sj-act="give"]').evaluate((b) => ({ disabled: b.disabled, aria: b.getAttribute('aria-disabled'), title: b.title }));
    assert.equal(btn.disabled, false, 'Contribute takes a tap (not a dead disabled button)');
    assert.equal(btn.aria, 'true', 'Contribute reads as off to a screen reader');
    await tapIn(row, '[data-sj-act="give"]');
    const note = await said(row);
    assert.ok(note, 'a tap on the greyed Contribute says something in the row');
    assert.match(note.text, new RegExp(`^You have no ${name.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')} to give\\. This step needs \\d+ more\\.$`));
    assert.equal(note.role, 'status', 'said in a live region');
    assert.equal(btn.title, note.text, 'the reason is also the button\'s description');
  });

  it('a tap on that row\'s words, and on its Max, says the same', async () => {
    const row = h.page.locator(`${PANEL} li.sj-req:not(.is-locked):not(.is-done)`, { has: h.page.locator('[data-sj-act="give"]') }).nth(1);
    await tapIn(row, 'small');
    const a = await said(row);
    assert.ok(a, 'a tap on the row\'s words says why');
    await row.evaluate((li) => { li.querySelector('[data-sj-why]').hidden = true; });
    await tapIn(row, '[data-sj-qty-max]');
    assert.equal((await said(row))?.text, a.text, 'Max says it too');
  });

  it('a locked work step says it opens once the steps above are done', async () => {
    const row = h.page.locator(`${PANEL} li.sj-req.is-locked`).first();
    assert.equal(await said(row, false), null);
    await tapIn(row, null);
    assert.equal((await said(row))?.text, 'This step opens once the steps above it are done.');
  });

  it('no page errors', () => {
    assert.deepEqual(h.errors, []);
  });
});
