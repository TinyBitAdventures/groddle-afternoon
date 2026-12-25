/**
 * Takes the Guide's numbered pictures (a part's `shot` with a `q`) from the real game, and measures where each number
 * goes by finding the button it names. The demos' own pictures come from record.mjs.
 *
 *   node tools/guide/pictures.mjs [slug or slug/<file>]...   --look=<dir> also saves the whole screen there
 */
import { execFileSync } from 'node:child_process';
import { mkdirSync, mkdtempSync, rmSync, statSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { openBrowser } from '../qa/browser.mjs';
import { startServer } from '../qa/serve.mjs';
import { FRAME, shotsOf } from './build.mjs';
import { act, demoSrc, gameReady, runSetup, stepDone } from './steps.mjs';
import { loadTopics } from './topics/index.mjs';

const root = join(dirname(fileURLToPath(import.meta.url)), '..', '..');
const args = process.argv.slice(2);
const flag = (n) => args.find((a) => a.startsWith(`--${n}=`))?.slice(n.length + 3);
const names = args.filter((a) => !a.startsWith('--'));
const keep = args.includes('--keep');
const look = flag('look');
const PICS = join(root, 'public', 'guide', 'pics');

const topics = await loadTopics({ only: names.length ? names.map((n) => n.split('/')[0]) : null });
const demos = topics.flatMap(shotsOf).filter(({ key }) => !names.some((n) => n.includes('/')) || names.some((n) => (n.includes('/') ? n.split('/')[1] === key : key.startsWith(`${n}-`)))).map(({ key, shot }) => ({ key, demo: { ...shot, steps: [] } }));
if (!demos.length) { console.error('no demos by that name'); process.exit(1); }

const server = await startServer({ root: join(root, 'public') });
const base = `http://127.0.0.1:${server.address().port}/`;
const chrome = await openBrowser({ label: `guide ${names.join(' ') || 'all'}`, waitMs: 60 * 60_000 });
const tmp = mkdtempSync(join(tmpdir(), 'guide-'));
mkdirSync(PICS, { recursive: true });
if (look) mkdirSync(look, { recursive: true });
const bad = [];

async function play({ key, demo }) {
  const [width, height] = demo.phone ? FRAME.phone : FRAME.wide;
  const ctx = await chrome.browser.newContext({ viewport: { width, height }, deviceScaleFactor: 2 });
  const page = await ctx.newPage();
  const errors = [];
  page.on('pageerror', (e) => errors.push(e.message.split('\n')[0]));
  const fail = (why) => { bad.push(`${key}: ${why}`); console.log(`✖ ${key}: ${why}`); };
  const snap = (n) => (look ? page.screenshot({ path: join(look, `${key}-${n}.png`) }) : null);
  try {
    await page.goto(demoSrc(demo, base), { timeout: 120_000 });
    const call = (fn, arg) => page.evaluate(fn === 'runSetup' ? runSetup : fn === 'ready' ? gameReady : stepDone, arg);
    const until = async (fn, arg, ms) => { const end = Date.now() + ms; while (Date.now() < end) { if (await call(fn, arg).catch(() => false)) return true; await page.waitForTimeout(150); } return false; };
    if (!await until('ready', null, 150_000)) { fail('the game did not start'); await snap('stuck'); return; }
    await page.waitForTimeout(900);
    await call('runSetup', demo.setup || []);
    await page.waitForTimeout(demo.settle || 2500);
    if (!keep) {
      const png = join(tmp, `${key}.png`);
      // The practice badge and the start's own notices are not part of what a picture shows (`notices: true` keeps them).
      const hide = await page.addStyleTag({ content: `#practice-badge${demo.notices ? '' : ', .notify-notices, #toast'} { visibility: hidden !important; }` });
      let clip = { x: 0, y: 0, width, height };
      if (demo.crop) {
        const b = await page.locator(demo.crop).locator('visible=true').first().boundingBox({ timeout: 6000 });
        const pad = demo.pad ?? 14;
        const x = Math.max(0, b.x - pad);
        const y = Math.max(0, b.y - pad);
        clip = { x, y, width: Math.min(width, b.x + b.width + pad) - x, height: Math.min(height, b.y + b.height + pad) - y };
      }
      await page.screenshot({ path: png, clip });
      if (demo.marks?.some((m) => m.at)) {
        const spots = [];
        for (const m of demo.marks) {
          if (!m.at) { spots.push([m.x, m.y]); continue; }
          const b = await page.locator(m.at).locator('visible=true').first().boundingBox({ timeout: 3000 }).catch(() => null);
          if (!b) { fail(`mark "${m.h}" is on nothing (${m.at})`); return; }
          const [ox, oy] = m.edge === 'left' ? [0, 0.5] : m.edge === 'top' ? [0.5, 0] : m.edge === 'right' ? [1, 0.5] : m.edge === 'bottom' ? [0.5, 1] : [0.5, 0.5];
          spots.push([(b.x + b.width * ox - clip.x) / clip.width, (b.y + b.height * oy - clip.y) / clip.height].map((n) => Math.round(Math.min(0.985, Math.max(0.015, n)) * 1000) / 10));
        }
        mkdirSync(join(root, 'tools/guide/marks'), { recursive: true });
        writeFileSync(join(root, 'tools/guide/marks', `${key}.json`), `${JSON.stringify(spots)}\n`);
      }
      await hide.evaluate((n) => n.remove());
      const out = join(PICS, `${key}.webp`);
      execFileSync('cwebp', ['-quiet', '-q', '84', '-m', '6', '-resize', String(Math.min(demo.phone ? 780 : 1600, Math.round((demo.crop ? (await page.locator(demo.crop).locator('visible=true').first().boundingBox()).width + 28 : width) * 2))), '0', png, '-o', out]);
    }
    await snap(0);
    for (const [i, step] of (demo.steps || []).entries()) {
      const n = i + 1;
      if (typeof step.point === 'string' && !await page.locator(step.point).locator('visible=true').count()) { fail(`step ${n} points at nothing (${step.point})`); await snap(n); return; }
      if (!step.done) { fail(`step ${n} has no done`); return; }
      if (!step.done.any && await call('stepDone', step.done)) { fail(`step ${n} is done before it is done`); await snap(n); return; }
      for (const a of step.act ? [].concat(step.act) : step.point ? [{ click: null }] : []) await act(page, a, step.point);
      if (!step.done.any && !await until('stepDone', step.done, 9000)) { fail(`step ${n} does not tick off: ${step.say}`); await snap(n); return; }
      await page.waitForTimeout(500);
      await snap(n);
    }
    if (errors.length) fail(`page error: ${errors[0]}`);
    else console.log(`✔ ${key} (${demo.steps.length} steps${keep ? '' : `, ${Math.round(statSync(join(PICS, `${key}.webp`)).size / 1024)} KB`})`);
  } catch (e) { fail(e.message.split('\n')[0]); await snap('stuck').catch(() => {}); } finally { await ctx.close(); }
}

const queue = [...demos];
await Promise.all(Array.from({ length: Math.min(Number(flag('jobs')) || 1, queue.length) }, async () => { while (queue.length) await play(queue.shift()); }));
await chrome.close();
await server.stop();
rmSync(tmp, { recursive: true, force: true });
console.log(`${demos.length - bad.length} of ${demos.length} demos play`);
process.exit(bad.length ? 1 : 0);
