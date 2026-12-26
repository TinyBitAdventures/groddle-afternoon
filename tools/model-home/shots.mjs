#!/usr/bin/env node
/**
 * Pictures of a model home to look at (readme.md, "Look at it"): the whole street and each room of its layout as the
 * game's own renderer draws them, and in the running game your Glitch on every seat. Takes the browser lock.
 *
 *   node tools/model-home/shots.mjs <tsid|layout|style> --out <folder> [--rooms] [--ends] [--seats] [--play] [--ref <picture.png>] [--only <seat words>]
 *
 * --rooms   whole.png, <room>.png (2x), and with --ref whole-vs-ref.png: the home over the saved picture (reference only)
 * --ends    end-<floor>-left.png and -right.png: walked to where each floor stops: are the feet on it?
 * --seats   sit-<n>-<label>.png for every seat, and for each couch a second Glitch beside you and lying down
 * --play    play-<room>.png: the game as a player sees it, standing in each room
 * None of them: all of them.
 */
import { spawnSync } from 'node:child_process';
import { mkdirSync, writeFileSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { LAB_HOMES, MODEL_HOMES } from '../../public/js/model-home.js?v=a64e8dce';
import { streetDecoSeats } from '../../public/js/deco-seats.js?v=04999961';
import { openBrowser } from '../qa/browser.mjs';
import { startServer } from '../qa/serve.mjs';
import { buildModelHomes } from './build.mjs';
import { floorAt } from './street.mjs';

const args = process.argv.slice(2);
const opt = (name) => (args.includes(name) ? args[args.indexOf(name) + 1] : '');
const every = !['--rooms', '--ends', '--seats', '--play'].some((a) => args.includes(a));
const want = (a) => every || args.includes(a);
const HOMES = [...MODEL_HOMES, ...LAB_HOMES];
/** What a home is called here: its layout, or in a row its style (small-1). */
const nameOf = (h) => h.style || h.layout;
const home = HOMES.find((h) => h.tsid === args[0] || nameOf(h) === args[0]);
if (!home || !opt('--out')) {
  console.log(`usage: shots.mjs <${HOMES.map(nameOf).join('|')}> --out <folder> [--rooms] [--ends] [--seats] [--play] [--ref <picture>]`);
  process.exit(2);
}
const out = resolve(opt('--out'));
mkdirSync(out, { recursive: true });
const { layout, street } = buildModelHomes().homes.find((h) => h.home === home);
const root = join(dirname(fileURLToPath(import.meta.url)), '..', '..');
const H = layout.size[1];
/** The floor under (x, y): its walk line's y there. */
const floorUnder = (x, y) => Math.min(...Object.values(layout.floors).filter((p) => x >= p[0][0] && x <= p.at(-1)[0]).map((p) => floorAt(p, x)).filter((fy) => fy >= y - 4), H);

const server = await startServer({ root, port: 0 });
const chrome = await openBrowser({ label: `model home ${nameOf(home)}`, waitMs: 60 * 60_000 });
const errors = new Set();
try {
  if (want('--rooms')) {
    const page = await (await chrome.browser.newContext()).newPage();
    page.on('pageerror', (e) => errors.add(String(e)));
    await page.goto(`http://127.0.0.1:${server.port}/tools/model-home/picture.html`);
    await page.waitForFunction(() => window.pictureReady === true, null, { timeout: 60_000 });
    const draw = async (name, box, scale) => {
      const url = await page.evaluate(([f, b, s]) => window.streetPicture(f, b, s), [`assets/streets/${home.tsid}.json`, box, scale]);
      writeFileSync(join(out, `${name}.png`), Buffer.from(url.split(',')[1], 'base64'));
    };
    await draw('whole', null, 1);
    for (const [name, box] of Object.entries(layout.rooms)) await draw(name, box, 2);
    if (opt('--ref')) spawnSync('magick', [join(out, 'whole.png'), resolve(opt('--ref')), '-append', join(out, 'whole-vs-ref.png')], { stdio: 'inherit' });
  }
  if (want('--seats') || want('--play') || want('--ends')) {
    const ctx = await chrome.browser.newContext({ viewport: { width: 1280, height: 800 }, deviceScaleFactor: 2 });
    await ctx.addInitScript(() => { try { localStorage.setItem('groddle-play-device', 'qa-game'); } catch { /* private window */ } });
    const page = await ctx.newPage();
    page.on('pageerror', (e) => errors.add(String(e)));
    const inside = () => page.waitForFunction((t) => globalThis.groddleQA?.snapshot?.()?.street?.tsid === t && document.querySelector('canvas')?.dataset.modelHome === '1', home.tsid, { timeout: 90_000 });
    /** The home, as a page opens on it; one for the Testers' Lab only is entered from the Lab, by its Teleporter. */
    const open = async () => {
      await page.goto(`http://127.0.0.1:${server.port}/public/play/?autostart=1&fresh=1&questoffer=off&hstip=0&timedemo=day${home.lab ? '&qa=testerlab' : `&streetdemo=${home.tsid}`}`);
      if (home.lab) {
        await page.waitForFunction(() => document.querySelector('canvas')?.dataset.testerLab === '1', null, { timeout: 90_000 });
        await page.waitForTimeout(4000);
        await page.evaluate(() => document.querySelector('[data-tlab-prototypes]').click());
        await page.click(`[data-tlab-home-go="${home.tsid}"]`);
      }
      await inside();
      await page.waitForTimeout(6000);
    };
    await open();
    const put = async (x, y) => {
      await page.evaluate(([a, b]) => globalThis.groddleQA.placeAvatar(a, b), [x, y - 2]);
      await page.waitForTimeout(1600);
    };
    const shot = (name, clip) => page.screenshot({ path: join(out, `${name}.png`), ...(clip ? { clip } : {}) });
    if (want('--ends')) {
      for (const [name, pts] of Object.entries(layout.floors)) {
        for (const [side, key, at] of [['left', 'ArrowLeft', pts[0][0] + 140], ['right', 'ArrowRight', pts.at(-1)[0] - 140]]) {
          await put(at, floorAt(pts, at));
          await page.keyboard.down(key);
          await page.waitForTimeout(1700);
          await page.keyboard.up(key);
          await page.waitForTimeout(900);
          const p = await page.evaluate(() => { const v = globalThis.groddleQA.snapshot().player; return [Math.round(v.x), Math.round(v.y)]; });
          console.log(`end-${name}-${side}`, p.join(', '), 'drawn', layout.drawn[name].join(' to '));
          await shot(`end-${name}-${side}`);
        }
      }
    }
    if (want('--play')) {
      for (const [name, [x1, y1, x2, y2]] of Object.entries(layout.rooms)) {
        const x = Math.round((x1 + x2) / 2);
        await put(x, floorUnder(x, y1 + (y2 - y1) * 0.6));
        await shot(`play-${name}`);
      }
    }
    if (want('--seats')) {
      const words = {};
      for (const { key, row, deco } of streetDecoSeats(street)) {
        const label = deco.seat?.label || deco.sprite;
        words[label] = (words[label] || 0) + 1;
        const name = `sit-${label.toLowerCase().replace(/\W+/g, '-')}${words[label] > 1 ? `-${words[label]}` : ''}`;
        if (opt('--only') && !name.includes(opt('--only'))) continue;
        const [x1, y, x2] = row.lines[0];
        await put(Math.max(30, x1 + 20), floorUnder(x1 + 20, y));
        const run = (verb) => page.evaluate(([k, v]) => globalThis.groddleSeats?.run(k, v), [key, verb]);
        const said = await run('seat_sit');
        await page.waitForTimeout(1800);
        const at = await page.evaluate(() => globalThis.groddleSeats.seat());
        console.log(name, said, JSON.stringify(at && { pose: at.pose, x: at.x, y: at.y }), 'line', x1, y, x2);
        await shot(name);
        if (deco.seat?.kind === 'couch') {
          await page.evaluate(() => globalThis.groddleSeats.beside('seat_sit'));
          await page.waitForTimeout(1500);
          await shot(`${name}-two`);
          await open();
          await put(Math.max(30, x1 + 20), floorUnder(x1 + 20, y));
          await run('seat_lie');
          await page.waitForTimeout(1800);
          await shot(`${name}-lying`);
        }
        await run('seat_stand');
        await page.waitForTimeout(400);
      }
    }
  }
} finally {
  if (errors.size) console.log('errors', [...errors].slice(0, 8));
  await chrome.close();
  await server.stop();
}
