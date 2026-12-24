/**
 * I461: a group's administrator changes who can join, in the game's edit form (Menu, Groups, ..., Edit group).
 * The words and the list are plain functions (js/group-privacy.js); the form runs in Chrome in the real game with
 * a made-up site. The site's rules are in tests/group-privacy-site.test.js, the hall's sign in the server repo.
 * Run: node --test tests/group-privacy.test.js
 */
import { after, before, describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { join } from 'node:path';
import { PRIVACY_TEXT, foundAfter, privacyLine, publicAsk } from '../public/js/group-privacy.js?v=fadaf5ec';
import { fakeSite, openMore, openPeoplePage, openTab, root } from './people-browser.js';

let playwright = null;
try { await import('../tools/qa/playwright-env.mjs'); playwright = await import('playwright'); } catch { /* no Playwright */ }

it('what the line under the choice says', () => {
  assert.equal(privacyLine({ members: 14, hall: { job: '694' } }, 'private'), 'Your 14 members stay. Your hall\'s sign will read "A Private Group" to everyone else, and the group leaves Find Groups.');
  assert.equal(privacyLine({ members: 1 }, 'private'), 'You stay in it. The group leaves Find Groups, and new members need an invitation.');
  assert.match(privacyLine({ members: 3 }, 'public'), /New members can read the group chat's recent lines\.$/);
  for (const t of [privacyLine({}, 'private'), privacyLine({ hall: {} }, 'public'), publicAsk('Zebra Club'), ...Object.values(PRIVACY_TEXT).map((v) => (typeof v === 'function' ? v('Zebra Club', 'private') : v))]) assert.doesNotMatch(t, /[\u2013\u2014]/);
});

it('Find Groups drops a group that went private, and keeps one that went public', () => {
  const found = [{ id: 7, mode: 'public' }, { id: 4, mode: 'public' }];
  assert.deepEqual(foundAfter(found, 7, 'private').map((g) => g.id), [4]);
  assert.deepEqual(foundAfter([{ id: 7, mode: 'private' }], 7, 'public'), [{ id: 7, mode: 'public' }]);
  assert.equal(foundAfter(null, 7, 'private'), null);
});

describe('I461: the edit form', { skip: !playwright && 'no playwright' }, () => {
  let server;
  let chrome;
  before(async () => {
    const { openBrowser } = await import('../tools/qa/browser.mjs');
    const { startServer } = await import('../tools/qa/serve.mjs');
    chrome = await openBrowser({ label: 'I461 group privacy', waitMs: 30 * 60_000 });
    server = await startServer({ root: join(root, 'public') });
  }, { timeout: 31 * 60_000 });
  after(async () => {
    await chrome?.close();
    await server?.stop();
  });

  it('private at once, public after a yes; Find Groups and the chip follow; a member hears it', { timeout: 120_000 }, async () => {
    const site = fakeSite();
    const ctx = await chrome.browser.newContext({ viewport: { width: 1280, height: 800 } });
    const page = await openPeoplePage(ctx, `http://127.0.0.1:${server.address().port}`, site);
    const puts = () => site.calls.filter((c) => c.method === 'PUT' && c.path === 'groups/7').map((c) => c.body);
    const chip = () => page.textContent('[data-groups-mine] [data-group="7"] .sw-chip');
    await openTab(page, 'groups');
    await page.waitForTimeout(400);
    assert.equal(await page.locator('[data-groups-found] [data-group="7"]').count(), 1);
    // Only its administrator has Edit.
    await openMore(page, 12);
    assert.equal(await page.locator('[data-group-edit="12"]').count(), 0);
    await page.keyboard.press('Escape');
    const edit = async (mode) => {
      await openMore(page, 7);
      await page.click('[data-group-edit="7"]');
      await page.click(`[data-group-edit-mode="${mode}"]`);
      await page.waitForTimeout(150);
    };
    await edit('private');
    assert.equal(await page.textContent('[data-group-edit-mode-line="7"]'), privacyLine({ members: 14, hall: {} }, 'private'));
    if (process.env.I461_SHOTS) {
      await page.waitForTimeout(5000);
      await page.screenshot({ path: `${process.env.I461_SHOTS}/form.png` });
    }
    await page.click('[data-group-edit-save="7"]');
    await page.waitForTimeout(500);
    assert.deepEqual(puts().at(-1), { description: site.groups[0].description, mode: 'private' });
    assert.equal(await chip(), 'Private');
    assert.equal(await page.locator('[data-groups-found] [data-group="7"]').count(), 0, 'gone from Find Groups at once');
    // Public asks first: Never mind sends nothing.
    await edit('public');
    await page.click('[data-group-edit-save="7"]');
    await page.waitForTimeout(400);
    if (process.env.I461_SHOTS) await page.screenshot({ path: `${process.env.I461_SHOTS}/ask.png` });
    assert.equal(await page.getByText(publicAsk('Zebra Club')).isVisible(), true);
    await page.locator('#quest-dialogue').getByRole('button', { name: PRIVACY_TEXT.no }).click();
    await page.waitForTimeout(300);
    assert.equal(puts().length, 1);
    await page.click('[data-group-edit-save="7"]');
    await page.waitForTimeout(400);
    await page.locator('#quest-dialogue').getByRole('button', { name: PRIVACY_TEXT.yes }).click();
    await page.waitForTimeout(500);
    assert.deepEqual([puts().at(-1).mode, puts().at(-1).confirm, await chip()], ['public', true, 'Public']);
    // The server's word to a member: another group's administrator changed it.
    await page.evaluate(() => globalThis.__people.client.msg({ t: 'group_mode', group: 12, private: false }));
    assert.equal(await page.textContent('[data-groups-mine] [data-group="12"] .sw-chip'), 'Public');
    // An older site answers with the mode as it was: the form says so and stays open.
    const answer = site.answer.bind(site);
    site.answer = (m, path, body) => answer(m, path, m === 'PUT' ? { description: body.description } : body);
    await edit('private');
    await page.click('[data-group-edit-save="7"]');
    await page.waitForTimeout(400);
    assert.equal(await page.textContent('[data-people-window] .sw-st'), PRIVACY_TEXT.failed);
    assert.equal(await chip(), 'Public');
    await ctx.close();
    assert.deepEqual(page.errors, []);
  });
});
