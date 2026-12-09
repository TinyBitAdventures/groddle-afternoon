/**
 * Glitchmas Tree board (Groddle Forest Junction, solo ?seasondate=2026-12-12, the site phase): the board's
 * label ("Glitchmas Tree project / 0% done") was a child of the board in the street's entity layer, and the
 * Hardware Vendor, who stands just right of the board and draws later, cut its end off ("Glitchmas Tree proje").
 * The label rides the fx layer now, above every street entity: nothing in the entity layer draws over it.
 * Browser part at 1440 x 900 and 390 x 844, Chrome. Holds the browser lock.
 * Run: node --test tests/glitchmas-board-label.test.js
 */
import assert from 'node:assert/strict';
import { after, before, describe, it } from 'node:test';
import { join } from 'node:path';

const root = join(import.meta.dirname, '..');
let pw = null;
try { await import('../tools/qa/playwright-env.mjs'); pw = await import('playwright'); } catch { /* no Playwright */ }

describe('the Glitchmas Tree board label reads in full beside the Hardware Vendor', { skip: !pw && 'no Playwright' }, () => {
  const h = {};
  before(async () => {
    const { startServer } = await import(join(root, 'tools/qa/serve.mjs'));
    h.server = await startServer({ root: join(root, 'public') });
    h.openBrowser = (await import(join(root, 'tools/qa/browser.mjs'))).openBrowser;
  });
  after(async () => { await h.server?.stop(); });

  it('no street entity draws over the label, on a computer and a phone', { timeout: 240_000 }, async () => {
    const b = await h.openBrowser({ label: 'glitchmas board label', waitMs: 30 * 60_000 });
    const out = {};
    try {
      for (const [w, ht] of [[1440, 900], [390, 844]]) {
        const ctx = await b.browser.newContext({ viewport: { width: w, height: ht } });
        const page = await ctx.newPage();
        page.setDefaultTimeout(20000);
        await page.goto(`http://127.0.0.1:${h.server.address().port}/play/?autostart=1&fresh=1&resetgame=1&questoffer=off&hstip=0&streetdemo=GLI3272LOTD1B1F&seasondate=2026-12-12`);
        await page.waitForFunction(() => !document.body.classList.contains('is-booting') && document.getElementById('overlay')?.classList.contains('hidden'), null, { timeout: 60_000 });
        await page.waitForFunction(() => globalThis.groddleTree?.boardLabel?.()?.text, null, { timeout: 30_000 });
        // Stand beside the tree (the QA panel's Go), so the board is in view.
        await page.evaluate(() => globalThis.groddleTree.go());
        await page.waitForTimeout(2500);
        await page.waitForFunction(() => globalThis.groddleTree?.boardLabel?.()?.text, null, { timeout: 30_000 });
        out[`${w}x${ht}`] = await page.evaluate(() => globalThis.groddleTree.boardLabel());
        await ctx.close();
      }
    } finally { await b.close(); }
    for (const [size, r] of Object.entries(out)) {
      assert.match(r.text, /^Glitchmas Tree project\n0% done$/, `${size}: the site phase's label`);
      assert.deepEqual(r.over, [], `${size}: drawn over by ${JSON.stringify(r)}`);
      assert.equal(r.layer, 'fx', `${size}: above the street's entities`);
    }
    const big = out['1440x900'];
    assert.ok(big.box.x >= 0 && big.box.x + big.box.w <= big.screen.w, `1440x900: the whole label on the screen ${JSON.stringify(big)}`);
  });
});
