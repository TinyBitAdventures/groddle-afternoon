/**
 * R80 (Austin 2026-12-10): a release marked as changing data old pages read (build.json reloadBefore)
 * saves and reloads an older open page at its next street change, with a line saying why; an ordinary
 * release stays a soft Update ready. Glitch's precedent: /force_reload_at_next_move (GSJS main.js
 * 2128-2138, glitch-client NCMsgHandler.as 818-833).
 *
 * Browser part, solo: the play page is served with an old build's stamp (data-at 100) and play/build.json
 * is answered by the test. First an unmarked newer build: the pill, and a street change reloads nothing.
 * Then a marked one (reloadBefore 200): the line saying why, nothing on the same street, and the next
 * trip saves and reloads; the reloaded page (the new build's stamp) stands on the destination and does
 * not reload again. Holds the browser lock.
 * Run: node --test tests/update-ready-street-reload-r80.test.js
 */
import assert from 'node:assert/strict';
import { after, before, describe, it } from 'node:test';
import { join } from 'node:path';
import { stamp } from '../tools/deploy/build-id.mjs';
import { UPDATE_TEXT } from '../public/js/update-check.js?v=8f525d95';

const root = join(import.meta.dirname, '..');
let chromium = null;
try { await import('../tools/qa/playwright-env.mjs'); chromium = (await import('playwright')).chromium; } catch { /* no Playwright */ }

const OLD = { id: 'aaaaaaaaaaaa', at: 100 };
const NEW = { id: 'bbbbbbbbbbbb', at: 200 };
const START = 'GIF12PMQ5121D68';
const NEXT = 'GCR10157DMK1L0G';

describe('R80: a marked release reloads an older page at its next street change', { skip: !chromium && 'no playwright' }, () => {
  const h = {};
  // The wait for the shared browser lock is not the test's time.
  before(async () => {
    const { openBrowser } = await import('../tools/qa/browser.mjs');
    const { startServer } = await import('../tools/qa/serve.mjs');
    h.server = await startServer({ root: join(root, 'public') });
    h.chrome = await openBrowser({ label: 'update-ready-street-reload-r80', waitMs: 30 * 60_000 });
  }, { timeout: 32 * 60_000 });
  after(async () => {
    await h.chrome?.close();
    await h.server?.stop();
  });

  it('unmarked: the pill only; marked: the line, then save and reload on the next trip, landing there', { timeout: 420_000 }, async () => {
    const base = `http://127.0.0.1:${h.server.address().port}`;
    const chrome = h.chrome;
    const seen = {};
    const ctx = await chrome.browser.newContext({ viewport: { width: 1280, height: 720 } });
    try {
      {
        const page = await ctx.newPage();
        let loads = 0;
        let buildFile = { build: NEW.id, version: 'v9.9.9', at: NEW.at };
        // The play page as a deploy would serve it: the old build's stamp first, the new one after a reload.
        await page.route((url) => url.pathname === '/play/' || url.pathname === '/play/index.html', async (route) => {
          if (route.request().resourceType() !== 'document') return route.continue();
          loads += 1;
          const res = await route.fetch();
          const build = loads <= 2 ? OLD : NEW;
          await route.fulfill({ response: res, body: stamp(await res.text(), build.id, build.at), headers: { ...res.headers(), 'content-type': 'text/html; charset=utf-8' } });
        });
        await page.route('**/play/build.json*', (route) => route.fulfill({ contentType: 'application/json', body: JSON.stringify(buildFile) }));
        const why = () => page.evaluate(() => ({ qa: Boolean(window.groddleQA?.travel), upd: Boolean(window.groddleUpdate), booting: document.body.classList.contains('is-booting'), street: window.groddleQA?.snapshot?.()?.street?.tsid || '', stamp: document.querySelector('meta[name="groddle-build"]')?.outerHTML || '', text: document.body.innerText.slice(0, 200) })).catch((e) => String(e));
        const up = (tsid) => window.groddleQA?.travel && window.groddleQA.snapshot?.()?.street?.tsid && (!tsid || window.groddleQA.snapshot().street.tsid === tsid) && !document.body.classList.contains('is-booting') && window.groddleUpdate;
        const ready = async (tsid = '') => {
          await page.waitForFunction(up, tsid, { timeout: 120_000 }).catch(async (err) => {
            throw new Error(`the page did not come up on ${tsid || 'a street'}: ${JSON.stringify(await why())} (${err.message})`);
          });
          return page.evaluate(() => window.groddleQA.snapshot().street.tsid);
        };
        const readyAny = () => ready('');
        const data = () => page.evaluate(() => {
          const d = document.querySelector('canvas')?.dataset || {};
          return Object.fromEntries(Object.entries(d).filter(([k]) => k.startsWith('update')));
        });
        const travel = async (tsid) => {
          page.evaluate((t) => window.groddleQA.travel(t), tsid).catch(() => {});
        };

        // A fresh game on START, then the page opened again without the reset (a reload keeps its query).
        await page.goto(`${base}/play/?autostart=1&questoffer=off&hstip=0&fresh=1&resetgame=1&awardautoclose=1&memqa=1&streetdemo=${START}`, { waitUntil: 'load' });
        await ready(START);
        await page.waitForTimeout(2500);
        await page.goto(`${base}/play/?autostart=1&questoffer=off&hstip=0&awardautoclose=1&memqa=1`, { waitUntil: 'load' });
        seen.resumed = await readyAny();
        await page.waitForTimeout(1500);
        seen.own = await page.evaluate(() => ({ own: window.groddleUpdate.own, ownAt: window.groddleUpdate.ownAt }));

        // An ordinary release: the pill, and a trip reloads nothing.
        await page.evaluate(() => window.groddleUpdate.check());
        await page.waitForFunction(() => document.querySelector('canvas')?.dataset.updateReady, null, { timeout: 10_000 });
        seen.soft = await data();
        await travel(NEXT);
        await ready(NEXT);
        await page.waitForTimeout(4000);
        seen.loadsAfterSoftTrip = loads;

        // A marked release (the page keeps checking while the pill waits).
        buildFile = { build: 'cccccccccccc', version: 'v9.9.10', at: 300, reloadBefore: NEW.at };
        await page.evaluate(() => window.groddleUpdate.check());
        await page.waitForFunction(() => document.querySelector('canvas')?.dataset.updateMustReload === '1', null, { timeout: 10_000 });
        seen.marked = await data();
        // The toast and the Activity list (pushActivity), shown or not.
        seen.saidWhy = await page.waitForFunction((line) => document.body.textContent.includes(line), UPDATE_TEXT.mustReload, { timeout: 5000 }).then(() => true, () => false);
        seen.pill = await page.evaluate(() => !document.getElementById('update-ready-btn')?.hidden);
        await page.waitForTimeout(4000);
        seen.loadsOnSameStreet = loads;

        // The next trip: save, then reload, on the destination.
        const reloaded = page.waitForEvent('framenavigated', { timeout: 90_000 });
        await travel(START);
        await reloaded;
        seen.landed = await readyAny();
        await page.waitForTimeout(5000);
        seen.loadsAfterMarkedTrip = loads;
        seen.after = await page.evaluate(() => ({
          own: window.groddleUpdate?.own,
          street: window.groddleQA.snapshot?.()?.street?.tsid,
          saved: JSON.parse(localStorage.getItem('groddle_player_location') || 'null')?.tsid || '',
        }));
      }
    } finally {
      await ctx.close();
    }
    const at = JSON.stringify(seen);
    assert.deepEqual(seen.own, { own: OLD.id, ownAt: OLD.at }, at);
    assert.equal(seen.soft.updateReady, NEW.id, at);
    assert.equal(seen.soft.updateMustReload, undefined, `an ordinary release asks for no reload: ${at}`);
    assert.equal(seen.loadsAfterSoftTrip, 2, `an ordinary release: a trip reloads nothing: ${at}`);
    assert.equal(seen.marked.updateReady, 'cccccccccccc', at);
    assert.ok(seen.saidWhy, `the line saying why: ${at}`);
    assert.ok(seen.pill, `the pill shows as ever: ${at}`);
    assert.equal(seen.loadsOnSameStreet, 2, `no reload on the same street: ${at}`);
    assert.equal(seen.loadsAfterMarkedTrip, 3, `one reload, at the street change, and none after: ${at}`);
    assert.equal(seen.after.own, NEW.id, at);
    assert.equal(seen.after.street, START, `the reloaded page stands on the destination: ${at}`);
    assert.equal(seen.after.saved, START, at);
  });
});
