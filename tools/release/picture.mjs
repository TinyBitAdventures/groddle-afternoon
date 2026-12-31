#!/usr/bin/env node
/**
 * Takes the pictures for What's New (Austin 2026-12-29: a highlight worth a picture gets one). It plays the
 * real game from this folder in Chrome and saves each shot as the 1080 x 720 webp the highlights use, only
 * ever from the local game as the default Glitchen: never a player's picture, name or save.
 *
 *   node tools/release/picture.mjs <module.mjs> [--out=<folder>]     (default public/play/whats-new)
 *
 * The module's default export: {
 *   q: the play page's own switches, such as 'questdemo=winter&winterpreview=portal' or 'streetdemo=<tsid>',
 *   shots: [{
 *     file: 'name'             saved as <out>/<name>.webp (left out: only sets the next one up),
 *     x, y                     put the player there,
 *     key: 'Enter' | [...]     press these,
 *     act: async (page) => {}  anything else (a Playwright page),
 *     wait: ms                 before the picture (2500),
 *     hud: true                keep the game's bars and windows (left out: the street alone),
 *     clip: [left, top, width] the part of the 1280 x 800 screen to keep, two thirds as tall (whole width),
 *   }] }
 * With no --out the picture is also copied to the local site, where /explainer/release shows it to pick.
 * window.__shot = { app, world, player, engine } in the page. Look at every picture before it goes in the draft.
 */
import { execFileSync } from 'node:child_process';
import { copyFileSync, existsSync, mkdirSync, rmSync, writeFileSync } from 'node:fs';
import { homedir } from 'node:os';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { openBrowser } from '../qa/browser.mjs';
import { startServer } from '../qa/serve.mjs';

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '../..');
const LOCAL = join(homedir(), 'Cove/Sites/groddle.localhost/game/play/whats-new');
const SCREEN = { width: 1280, height: 800 };
const PLAY = 'autostart=1&questoffer=off&hstip=0&fresh=1&resetgame=1&qurazy=off&companions=0&ui=modern&awardautoclose=1&seasonnotice=off&weather=off';
const HOOK = 'app.stage.addChild(world);';

/** The part of the screen a shot keeps, never past its edges. */
export function clipOf([x = 0, y = 0, width = 0] = []) {
  const w = Math.min(width || Math.min(SCREEN.width, SCREEN.height * 1.5), SCREEN.width, SCREEN.height * 1.5);
  const h = Math.round((w * 2) / 3);
  return { x: Math.max(0, Math.min(x, SCREEN.width - w)), y: Math.max(0, Math.min(y, SCREEN.height - h)), width: w, height: h };
}

async function main() {
  const [file, ...rest] = process.argv.slice(2);
  if (!file || file.startsWith('--')) throw new Error('usage: node tools/release/picture.mjs <module.mjs> [--out=<folder>]');
  const asked = rest.find((a) => a.startsWith('--out='))?.slice(6);
  const out = resolve(asked || join(ROOT, 'public/play/whats-new'));
  const { q = '', shots = [] } = (await import(pathToFileURL(resolve(file)))).default;
  mkdirSync(out, { recursive: true });
  const server = await startServer({ root: `${ROOT}/` });
  const { browser, close } = await openBrowser({ label: "What's New pictures", waitMs: 1200000 });
  try {
    const page = await (await browser.newContext({ viewport: SCREEN, deviceScaleFactor: 2 })).newPage();
    page.on('pageerror', (e) => console.error('page error:', e.message.slice(0, 200)));
    await page.route(/\/game\.js(\?|$)/, async (route) => {
      const res = await route.fetch();
      const code = await res.text();
      if (!code.includes(HOOK)) throw new Error('game.js no longer adds the world where picture.mjs looks');
      await route.fulfill({ response: res, body: code.replace(HOOK, `${HOOK} window.__shot = { app, world, get player() { return player; }, get engine() { return engine; } };`) });
    });
    await page.goto(`http://127.0.0.1:${server.address().port}/public/play/?${PLAY}&${q}`);
    await page.waitForFunction(() => window.groddlePack?.grant && window.__shot && !document.body.classList.contains('is-booting'), null, { timeout: 90000 });
    await page.waitForTimeout(5000);
    await page.addStyleTag({ content: '.notify-notices{visibility:hidden!important} .is-shot *{visibility:hidden!important} .is-shot canvas.is-street{visibility:visible!important}' });
    await page.evaluate(() => window.__shot.app.canvas.classList.add('is-street'));
    for (const s of shots) {
      if (s.x != null) await page.evaluate(([x, y]) => { Object.assign(window.__shot.player, { x, y, vx: 0, vy: 0 }); }, [s.x, s.y]);
      for (const k of [s.key || []].flat()) { await page.keyboard.press(k); await page.waitForTimeout(900); }
      if (s.act) await s.act(page);
      await page.waitForTimeout(s.wait ?? 2500);
      if (!s.file) continue;
      await page.evaluate((on) => document.body.classList.toggle('is-shot', on), !s.hud);
      const png = join(out, `.${s.file}.png`);
      writeFileSync(png, await page.screenshot({ clip: clipOf(s.clip) }));
      await page.evaluate(() => document.body.classList.remove('is-shot'));
      execFileSync('magick', [png, '-resize', '1080x720!', '-quality', '84', join(out, `${s.file}.webp`)]);
      rmSync(png);
      if (!asked && existsSync(LOCAL)) copyFileSync(join(out, `${s.file}.webp`), join(LOCAL, `${s.file}.webp`));
      console.log(join(out, `${s.file}.webp`));
    }
  } finally {
    await close();
    server.close?.();
  }
}

if (import.meta.url === pathToFileURL(process.argv[1] || '').href) main().then(() => process.exit(0), (err) => { console.error(`picture: ${err.message}`); process.exit(1); });
