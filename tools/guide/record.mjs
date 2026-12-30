/**
 * Records the Guide's demos from the real game: each is played once in Chrome with real clicks and keys, and the
 * screen is saved at every step as the game's own HTML, the CSS it uses and a still of the street behind it. The pages
 * show those (guide/guide.js): no game runs there, and a demo can't drift from the game except until the next recording.
 * A demo whose steps don't tick off is reported and not saved, and the run exits 1.
 *
 *   node tools/guide/record.mjs                       every demo and numbered picture
 *   node tools/guide/record.mjs chat mail/open-mail   these topics, or one of them
 *   --look=<dir>  also save each step's screenshot there
 */
import { execFileSync } from 'node:child_process';
import { mkdirSync, mkdtempSync, readdirSync, rmSync, writeFileSync } from 'node:fs';
import { createHash } from 'node:crypto';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { openBrowser } from '../qa/browser.mjs';
import { startServer } from '../qa/serve.mjs';
import { FRAME, demosOf } from './build.mjs';
import { act, demoSrc, gameReady, runSetup, stepDone } from './steps.mjs';
import { freeze, usedCss } from './freeze.mjs';
import { loadTopics } from './topics/index.mjs';

const root = join(dirname(fileURLToPath(import.meta.url)), '..', '..');
const args = process.argv.slice(2);
const names = args.filter((a) => !a.startsWith('--'));
const look = args.find((a) => a.startsWith('--look='))?.slice(7);
const OUT = join(root, 'public', 'guide', 'demos');
const PICS = join(root, 'public', 'guide', 'pics');
const topics = await loadTopics({ only: names.length ? names.map((n) => n.split('/')[0]) : null });
const demos = topics.flatMap(demosOf).filter(({ key }) => !names.length || names.some((n) => (n.includes('/') ? key === n.replace('/', '-') : key.startsWith(`${n}-`))));
if (!demos.length) { console.error('no demos by that name'); process.exit(1); }

const server = await startServer({ root: join(root, 'public') });
const base = `http://127.0.0.1:${server.address().port}/`;
const chrome = await openBrowser({ label: `guide record ${names.join(' ') || 'all'}`, waitMs: 60 * 60_000 });
const tmp = mkdtempSync(join(tmpdir(), 'guide-'));
mkdirSync(OUT, { recursive: true });
if (look) mkdirSync(look, { recursive: true });
const bad = [];

/** The street alone (every bit of interface out of sight, by opacity: a hidden box would lose the keyboard), as a webp; one that looks the same as the last is reused. */
async function street(page, key, n, shots) {
  const hide = await page.addStyleTag({ content: 'body *:not(#wrap):not(#game-root):not(#game-root > canvas:first-of-type) { opacity: 0 !important; }' });
  const png = join(tmp, `${key}-${n}.png`);
  await page.screenshot({ path: png });
  await hide.evaluate((x) => x.remove());
  const last = shots.at(-1);
  if (last) {
    let diff = 1;
    try { execFileSync('compare', ['-metric', 'RMSE', last.png, png, 'null:'], { stdio: ['ignore', 'ignore', 'pipe'] }); diff = 0; } catch (e) { diff = Number(/\(([\d.e-]+)\)/.exec(String(e.stderr))?.[1] ?? 1); }
    if (diff < 0.075) return last.file;
  }
  const file = `${key}-${n}.webp`;
  execFileSync('cwebp', ['-quiet', '-q', '80', '-m', '6', png, '-o', join(OUT, file)]);
  shots.push({ png, file });
  return file;
}

async function record({ key, demo }) {
  const [width, height] = demo.phone ? FRAME.phone : FRAME.wide;
  const ctx = await chrome.browser.newContext({ viewport: { width, height }, deviceScaleFactor: 1.5 });
  const page = await ctx.newPage();
  const fail = (why) => { bad.push(key); console.log(`✖ ${key}: ${why}`); };
  const until = async (test, ms) => { const end = Date.now() + ms; while (Date.now() < end) { if (await test().catch(() => false)) return true; await page.waitForTimeout(120); } return false; };
  for (const f of readdirSync(OUT)) if (f === `${key}.json` || new RegExp(`^${key}-\\d+\\.webp$`).test(f)) rmSync(join(OUT, f));
  try {
    await page.goto(demoSrc(demo, base), { timeout: 120_000 });
    if (!await until(() => page.evaluate(gameReady), 150_000)) return fail('the game did not start');
    // The start's own notices and the practice badge are not part of any step (`notices: true` keeps the notices). A setup that closes an award needs to see it.
    await page.addStyleTag({ content: `#practice-badge${demo.notices ? '' : ', .notify-notices'}${/award/.test(JSON.stringify([demo.setup, demo.steps])) ? '' : ', #award-screen'} { display: none !important; }` });
    await page.waitForTimeout(1200);
    await page.evaluate(runSetup, demo.setup || []);
    await page.waitForTimeout(demo.settle || 1500);
    const scenes = [];
    const shots = [];
    const take = async () => {
      // The pointer rests out of the way (`park`: [x, y] in % where the pointer itself holds something).
      await page.mouse.move(...(demo.park ? [(demo.park[0] / 100) * width, (demo.park[1] / 100) * height] : [2, height - 2]));
      await page.waitForTimeout(350);
      if (look) await page.screenshot({ path: join(look, `${key}-${scenes.length}.png`) });
      if (!scenes.length) {
        // The page's own picture of the demo: what shows before it is set up, and on the contents page.
        const png = join(tmp, `${key}-cover.png`);
        await page.screenshot({ path: png });
        execFileSync('cwebp', ['-quiet', '-q', '78', '-m', '6', '-resize', demo.phone ? '585' : '960', '0', png, '-o', join(PICS, `${key}.webp`)]);
      }
      const bg = await street(page, key, scenes.length, shots);
      scenes.push({ ...(await page.evaluate(freeze, bg)), bg });
    };
    await take();
    for (const [i, step] of demo.steps.entries()) {
      const n = i + 1;
      if (typeof step.point === 'string' && !await page.locator(step.point).locator('visible=true').count()) return fail(`step ${n} points at nothing (${step.point})`);
      if (!step.done.any && await page.evaluate(stepDone, step.done)) return fail(`step ${n} is done before it is done`);
      for (const a of step.act ? [].concat(step.act) : step.point ? [{ click: null }] : []) await act(page, a, step.point);
      if (!step.done.any && !await until(() => page.evaluate(stepDone, step.done), step.wait || 9000)) return fail(`step ${n} does not tick off: ${step.say}`);
      await page.waitForTimeout(450);
      await take();
    }
    const css = await page.evaluate(usedCss, base);
    // A picture drawn in the page (the street's small map, a face) is a file of its own, one for every screen that has it.
    for (const s of scenes) s.html = s.html.replace(/data:image\/(webp|png|jpeg);base64,([A-Za-z0-9+/=]{1500,})/g, (_, type, b64) => {
      const bytes = Buffer.from(b64, 'base64');
      const file = `i-${createHash('sha256').update(bytes).digest('hex').slice(0, 12)}.${type}`;
      writeFileSync(join(OUT, file), bytes);
      return `guide/demos/${file}`;
    });
    // Addresses from the site's root (the page's <base>), never this run's own server.
    const body = JSON.stringify({ size: [width, height], css, scenes }).replace(/blob:http:\/\/127\.0\.0\.1:\d+\/[0-9a-f-]{36}/g, '').replaceAll(base, '');
    writeFileSync(join(OUT, `${key}.json`), body);
    console.log(`✔ ${key}: ${demo.steps.length} steps, ${Math.round(body.length / 1024)} KB, ${shots.length} still${shots.length === 1 ? '' : 's'} (${createHash('sha256').update(body).digest('hex').slice(0, 8)})`);
  } catch (e) { fail(e.message.split('\n')[0]); } finally { await ctx.close(); }
  return undefined;
}

for (const d of demos) await record(d);
await chrome.close();
await server.stop();
rmSync(tmp, { recursive: true, force: true });
console.log(`${demos.length - bad.length} of ${demos.length} demos recorded`);
process.exit(bad.length ? 1 : 0);
