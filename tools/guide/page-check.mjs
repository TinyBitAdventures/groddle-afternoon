/**
 * The Guide's pages as a visitor uses them: every demo clicked through to its end in the page itself, no game loaded.
 *   node tools/guide/page-check.mjs [slug ...] [--shots=<dir>]
 */
import { mkdirSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { openBrowser } from '../qa/browser.mjs';
import { startServer } from '../qa/serve.mjs';
import { loadTopics } from './topics/index.mjs';

const root = join(dirname(fileURLToPath(import.meta.url)), '..', '..');
const slugs = process.argv.slice(2).filter((a) => !a.startsWith('--'));
const dir = process.argv.find((a) => a.startsWith('--shots='))?.slice(8);
if (dir) mkdirSync(dir, { recursive: true });
const topics = await loadTopics({ only: slugs.length ? slugs : null });
const server = await startServer({ root: join(root, 'public') });
const base = `http://127.0.0.1:${server.address().port}/`;
const chrome = await openBrowser({ label: 'guide pages', waitMs: 60 * 60_000 });
let failed = 0;
const ok = (what, yes) => { console.log(`${yes ? '✔' : '✖'} ${what}`); if (!yes) failed += 1; };
try {
  const page = await (await chrome.browser.newContext({ viewport: { width: 1360, height: 960 } })).newPage();
  const errors = [];
  const asked = [];
  page.on('pageerror', (e) => errors.push(e.message));
  page.on('request', (r) => asked.push(r.url().replace(base, '')));
  page.on('response', (r) => { if (r.status() >= 400) errors.push(`${r.status()} ${r.url()}`); });
  /** The page scrolls smoothly, and a tall demo's top can be over the window's: a click waits until it stands still. */
  const still = async () => { for (let was = NaN, n = 0; n < 40; n += 1) { const y = await page.evaluate(() => scrollY); if (y === was) return; was = y; await page.waitForTimeout(120); } };
  for (const t of topics) {
    await page.goto(`${base}guide/${t.slug}/`);
    for (const x of t.parts.filter((p) => p.demo)) {
      const demo = page.locator(`[data-demo="${t.slug}-${x.id}"]`);
      if (!await demo.getAttribute('data-key')) { ok(`${t.slug}/${x.id}: recorded`, false); continue; }
      await demo.scrollIntoViewIfNeeded();
      await page.locator(`[data-demo="${t.slug}-${x.id}"].is-ready`).waitFor({ timeout: 20_000 });
      const frame = demo.frameLocator('.gd-frame');
      await still();
      await page.waitForTimeout(400);
      if (await demo.locator('.gd-frame').evaluate((f) => getComputedStyle(f).opacity) !== '1') ok(`${t.slug}/${x.id}: its screen shows`, false);
      let stuck = 0;
      for (const [i, s] of x.demo.steps.entries()) {
        await page.waitForTimeout(250);
        if (dir) await demo.screenshot({ path: join(dir, `${t.slug}-${x.id}-${i}.png`) });
        const ring = frame.locator('#gd-ring');
        const acts = [].concat(s.act || []);
        const typed = acts.find((a) => a.type)?.type;
        if (await ring.count() && !acts.some((a) => a.drag || a.hold)) {
          await demo.evaluate((n) => n.scrollIntoView({ block: 'start', behavior: 'instant' }));
          await still();
          const b = await ring.boundingBox();
          await page.mouse.click(b.x + b.width / 2, b.y + b.height / 2);
          if (typed) await page.waitForTimeout(typed.length * 60 + 700);
        } else {
          if (!await ring.count() && s.point) ok(`${t.slug}/${x.id}: step ${i + 1} has its ring`, false);
          await demo.getByText('Next', { exact: true }).click();
        }
        await page.waitForTimeout(150);
        if (await demo.locator('.gd-steps li.is-done').count() !== i + 1) { stuck = i + 1; break; }
      }
      if (dir) await demo.screenshot({ path: join(dir, `${t.slug}-${x.id}-end.png`) });
      ok(`${t.slug}/${x.id}${stuck ? `: stuck at step ${stuck}` : ''}`, !stuck);
    }
  }
  ok('no game is loaded', !asked.some((u) => /^(play\/|game\.js|js\/|vendor\/)/.test(u) && !/^js\/data-/.test(u)));
  ok(`no errors${errors.length ? `: ${[...new Set(errors)].slice(0, 4).join(' | ')}` : ''}`, !errors.length);
} finally { await chrome.close(); await server.stop(); }
process.exit(failed ? 1 : 0);
