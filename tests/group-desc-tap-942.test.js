/**
 * #942 (R60; an iPhone 402 x 812 upright and sideways): a group's description in the People window's
 * Groups tab was cut to one line with an ellipsis, and nothing on a phone showed the rest: the row's
 * title= tooltip is hover only (js/ui/social-window.js .sw-l2; groups-feature.js groupRow; the Greeters
 * row, greeters-feature.js section). A row that keeps its whole line in a tooltip now shows it in full on
 * a tap of its text, and folds it on a second tap. The play pages also set -webkit-text-size-adjust: 100%
 * (as play/phone/phone.css and restoration.css), so Safari sideways keeps the game's own text sizes.
 * WebKit, touch, the game's own style.css and social-window.js rows.
 * Run: node --test tests/group-desc-tap-942.test.js
 */
import { describe, it, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { readFileSync } from 'node:fs';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');

let playwright = null;
// R52: the WebKit build on a non-Ubuntu Linux needs its environment before Playwright loads.
try { await import('../tools/qa/playwright-env.mjs'); playwright = await import('playwright'); } catch { /* no Playwright */ }
const LOCK_WAIT_MS = 30 * 60_000;

const DESC = 'Seeking to ease the way through the era known as the Time of Considerable Political Strife, one street at a time.';
const GREET = 'You are a Greeter. New players arriving at Gentle Island will see you on the list of people who can help them find their way.';
const PAGE = `<!doctype html><html class="touch-phone" data-ui="modern"><head><meta name="viewport" content="width=device-width, initial-scale=1">
<link rel="stylesheet" href="/style.css"></head><body style="margin:0">
<script type="module">
import { createSocialWindow, swRow, swBtn } from '/js/ui/social-window.js';
const w = createSocialWindow({ title: 'People', tabs: [{ id: 'groups', label: 'Groups' }] });
document.body.append(w.shade); w.open('groups');
const body = w.panels.groups?.body || document.querySelector('.sw-body');
const ul = document.createElement('ul'); ul.className = 'sw-rows';
const tile = document.createElement('span'); tile.className = 'sw-tile'; tile.textContent = 'R';
// groups-feature.js groupRow: a public group the search found.
ul.append(swRow({ pic: tile, name: 'Rigidity Coalition', meta: [${JSON.stringify(DESC)}, '6 members'].join(' · '),
  actions: [swBtn('Join', { kind: 'primary' })], attrs: { 'data-group': '1', title: ${JSON.stringify(DESC)} } }));
// greeters-feature.js section: the Greeters row.
ul.append(swRow({ name: 'Greeters', meta: ${JSON.stringify(GREET)}, attrs: { 'data-greeters': 'full', title: ${JSON.stringify(GREET)} } }));
body.append(ul);
window.ready = true;
</script></body></html>`;

it('#942: the play pages keep their own text sizes in Safari (-webkit-text-size-adjust: 100%)', () => {
  // Playwright's WebKit on Linux has no text autosizing (an iOS feature), so this is read from the sheet.
  const css = readFileSync(join(root, 'public/style.css'), 'utf8');
  assert.match(css, /^:root \{ -webkit-text-size-adjust: 100%; text-size-adjust: 100%; \}$/m);
  for (const page of ['public/play/index.html', 'public/play/online/index.html']) assert.match(readFileSync(join(root, page), 'utf8'), /href="style\.css[?"]/);
});

describe('#942: a group description can be read in full by touch (WebKit, iPhone)', { skip: !playwright && 'no playwright' }, () => {
  let server = null;
  let wk = null;
  before(async () => {
    const { openBrowser } = await import('../tools/qa/browser.mjs');
    const { startServer } = await import('../tools/qa/serve.mjs');
    server = await startServer({ root: join(root, 'public') });
    try {
      wk = await openBrowser({ label: 'group-desc-tap-942 test (WebKit)', engine: 'webkit', waitMs: LOCK_WAIT_MS });
    } catch (e) { console.error(`no WebKit: ${e.message}`); wk = null; }
  }, { timeout: LOCK_WAIT_MS + 60_000 });
  after(async () => {
    await wk?.close();
    await server?.stop();
  });

  for (const vp of [{ width: 402, height: 812 }, { width: 812, height: 402 }]) {
    it(`${vp.width} x ${vp.height}: a tap shows the whole line, a second tap folds it`, { timeout: 60_000 }, async (t) => {
      if (!wk) {
        t.skip('no WebKit (tools/qa/setup-webkit.sh)');
        return;
      }
      const ctx = await wk.browser.newContext({ ...playwright.devices['iPhone 15 Pro'], viewport: vp, screen: vp });
      const page = await ctx.newPage();
      const base = `http://127.0.0.1:${server.address().port}`;
      await page.route(`${base}/__test942.html`, (r) => r.fulfill({ status: 200, contentType: 'text/html', body: PAGE }));
      await page.goto(`${base}/__test942.html`);
      await page.waitForFunction(() => window.ready && document.querySelectorAll('.sw-l2').length === 2, null, { timeout: 15_000 });
      const read = () => page.evaluate(() => [...document.querySelectorAll('.sw-l2')].map((l2) => ({
        cut: l2.scrollWidth > l2.clientWidth + 1 || getComputedStyle(l2).whiteSpace === 'nowrap',
        lines: Math.round(l2.getBoundingClientRect().height / parseFloat(getComputedStyle(l2).lineHeight || '16')),
      })));
      const before = await read();
      assert.ok(before.every((r) => r.cut), `both lines start cut to one line: ${JSON.stringify(before)}`);
      for (const sel of ['[data-group] .sw-what', '[data-greeters] .sw-what']) await page.tap(sel);
      await page.waitForTimeout(200);
      const open = await read();
      for (const sel of ['[data-group] .sw-what', '[data-greeters] .sw-what']) await page.tap(sel);
      await page.waitForTimeout(200);
      const folded = await read();
      await ctx.close();
      assert.deepEqual(open.map((r) => r.cut), [false, false], `after a tap: ${JSON.stringify(open)}`);
      assert.deepEqual(folded.map((r) => r.cut), [true, true], `after a second tap: ${JSON.stringify(folded)}`);
    });
  }
});
