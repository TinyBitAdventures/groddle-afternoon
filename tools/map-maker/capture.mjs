#!/usr/bin/env node
/**
 * The Map maker page's pictures (public/map-maker/shots/*.webp; the page is tools/map-maker/to-minn.mjs,
 * the demo /map-maker/demo/). Every picture is the real thing, taken from this checkout's public/
 * served locally (tools/qa/serve.mjs), one Chrome behind the browser lock:
 *
 * - editor, picker, walk, findings: the demo (js/builder/maker-demo.js) on its copy of Hechey Track:
 *   a tree selected with the inspector, the deco picker searching "tree", walking, the validator;
 * - ashomel-editor: Mount Ashomel, the first community map, open in the same editor (the demo's
 *   in-memory client takes the whole map, api.adopt, through the page's groddleMakerDemoSeed);
 * - ashomel-foot, ashomel-rim: Mount Ashomel played in the game (/play/?mapdraft=), the site's play
 *   route and the map's art answered from the map pack (the player-art route /maps-art/).
 *
 * Mount Ashomel comes from a map pack (tools/maps/export-draft.mjs: map.json and art/), given with
 * --pack=<folder>; without it the Ashomel pictures are skipped. Its art is its author's, dedicated
 * CC0 1.0 (each piece's licence row says so); the rest is Tiny Speck's CC0 library.
 *
 *   node tools/map-maker/capture.mjs [--pack=<map pack folder>] [--only=editor,walk,...]
 *
 * Pictures for website pages only, so lossy WebP (quality 88), at the window's own size (1440 x 900).
 */
import { execFileSync } from 'node:child_process';
import { existsSync, mkdirSync, readFileSync, rmSync } from 'node:fs';
import { join } from 'node:path';
import { tmpdir } from 'node:os';
import { GAME_DIR } from '../repos.mjs';
import { playBundle } from '../../tests/fixtures/builder/community-map.mjs';

const args = Object.fromEntries(process.argv.slice(2).map((a) => a.replace(/^--/, '').split('=')).map(([k, v]) => [k, v ?? true]));
const OUT = join(GAME_DIR, 'public', 'map-maker', 'shots');
const ONLY = args.only ? new Set(String(args.only).split(',')) : null;
const want = (name) => !ONLY || ONLY.has(name);
const VIEW = { width: 1440, height: 900 };
const ASHOMEL_ID = 'm1-a5h0e1';

function webp(png, name) {
  execFileSync('cwebp', ['-quiet', '-q', '88', '-m', '6', png, '-o', join(OUT, `${name}.webp`)]);
  console.log(`wrote public/map-maker/shots/${name}.webp`);
}

async function main() {
  const { openBrowser } = await import('../qa/browser.mjs');
  const { startServer } = await import('../qa/serve.mjs');
  mkdirSync(OUT, { recursive: true });
  const tmp = join(tmpdir(), `map-maker-shots-${process.pid}`);
  mkdirSync(tmp, { recursive: true });
  const pack = args.pack ? String(args.pack) : '';
  const map = pack && existsSync(join(pack, 'map.json')) ? JSON.parse(readFileSync(join(pack, 'map.json'), 'utf8')) : null;
  if (pack && !map) throw new Error(`${pack}/map.json: no map pack there`);
  const zone = map ? { ...map.zone, id: ASHOMEL_ID } : null;
  const artBySha = new Map(map ? Object.values(map.art).map((a) => [a.sha256, join(pack, a.file)]) : []);

  const server = await startServer({ root: join(GAME_DIR, 'public') });
  const base = `http://127.0.0.1:${server.address().port}`;
  const chrome = await openBrowser({ label: 'map maker pictures', waitMs: 1_800_000 });
  try {
    const ctx = await chrome.browser.newContext({ viewport: VIEW, colorScheme: 'light' });
    // The map's own art (the site's /maps-art/<id>/<sha256>), and the play route for /play/?mapdraft=.
    await ctx.route(/\/maps-art\//, (route) => {
      const sha = new URL(route.request().url()).pathname.split('/').pop();
      const file = artBySha.get(sha);
      return file ? route.fulfill({ status: 200, contentType: 'image/webp', body: readFileSync(file) }) : route.fulfill({ status: 404, body: '' });
    });
    await ctx.route(/\/(wp-json|wp-admin)\//, (route) => {
      const url = new URL(route.request().url());
      if (url.pathname === '/wp-admin/admin-ajax.php') return route.fulfill({ status: 200, body: '0123456789' });
      if (zone && url.pathname === `/wp-json/groddle/v1/maps/drafts/${ASHOMEL_ID}/play`) {
        const bundle = playBundle(zone);
        for (const [name, row] of Object.entries(zone.assets)) if (row.origin === 'player') bundle.art[name] = { sha256: row.sha256, url: `/maps-art/${ASHOMEL_ID}/${row.sha256}` };
        return route.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify(bundle) });
      }
      return route.fulfill({ status: 404, contentType: 'application/json', body: JSON.stringify({ code: 'rest_no_route', message: 'No route.', data: { status: 404 } }) });
    });
    const tab = await ctx.newPage();
    tab.on('pageerror', (e) => console.error(`page error: ${e}`));
    const shot = async (name, clip) => {
      const png = join(tmp, `${name}.png`);
      await tab.screenshot({ path: png, ...(clip ? { clip } : {}) });
      webp(png, name);
    };
    const qa = (fn, arg) => tab.evaluate(fn, arg);
    const open = async () => {
      await tab.goto(`${base}/map-maker/demo/`);
      await tab.waitForFunction(() => document.querySelector('[data-builder]')?.dataset.ready === '1', null, { timeout: 120_000 });
      // The first-steps tips are the editor's own; the pictures show the street.
      await tab.evaluate(() => document.querySelector('[data-builder-tips-close]')?.click());
      await tab.waitForTimeout(2500);
    };

    if (want('editor') || want('picker') || want('findings') || want('walk')) {
      await open();
      if (want('editor')) {
        // A tree on the middleground, selected: its handles and the inspector.
        const id = await qa(() => {
          const z = window.groddleBuilderQA.zone();
          const mg = z.streets[0].street.layers.find((l) => l.id === 'middleground');
          const cam = window.groddleBuilderQA.state().cam;
          const tree = mg.decos.find((d) => /tree/.test(d.sprite) && d.x > cam.x + 500 && d.x < cam.x + 900) || mg.decos.find((d) => /tree/.test(d.sprite));
          return tree?.id || null;
        });
        if (id) await qa((d) => window.groddleBuilderQA.select([d]), id);
        await tab.waitForTimeout(800);
        await shot('editor');
        await qa(() => window.groddleBuilderQA.select([]));
      }
      if (want('picker')) {
        await tab.click('[data-builder-picker] > summary');
        await tab.fill('[data-builder-picker-search]', 'tree');
        await tab.waitForTimeout(2500);
        // The thumbnails in view: the panel scrolled so the search box sits at its top.
        await tab.evaluate(() => document.querySelector('[data-builder-picker-search]')?.scrollIntoView({ block: 'start' }));
        await tab.waitForTimeout(1500);
        await shot('picker');
        await tab.click('[data-builder-picker] > summary');
      }
      if (want('findings')) {
        await tab.click('[data-builder-validate]');
        await tab.waitForTimeout(2500);
        await shot('findings');
        await tab.click('[data-builder-validate]');
      }
      if (want('walk')) {
        await tab.click('button:has-text("Walk")');
        await tab.waitForTimeout(1200);
        await tab.keyboard.down('ArrowRight');
        await tab.waitForTimeout(1600);
        await tab.keyboard.up('ArrowRight');
        await tab.keyboard.press('Space');
        await tab.waitForTimeout(260);
        await shot('walk');
        await tab.keyboard.press('Escape');
      }
    }

    if (zone && want('ashomel-editor')) {
      // The whole map, handed to the demo before it loads (maker-demo.js groddleMakerDemoSeed).
      const seeded = await ctx.newPage();
      await seeded.addInitScript((z) => { window.groddleMakerDemoSeed = { zone: z, street: 'rim', camera: { x: 700, y: 820, zoom: 0.42 } }; }, zone);
      await seeded.goto(`${base}/map-maker/demo/`);
      await seeded.waitForFunction((id) => document.querySelector('[data-builder]')?.dataset.ready === '1' && window.groddleBuilderQA?.state().draft === id && window.groddleBuilderQA.state().decos > 0, ASHOMEL_ID, { timeout: 120_000 });
      await seeded.evaluate(() => document.querySelector('[data-builder-tips-close]')?.click());
      await seeded.waitForTimeout(6000);
      const png = join(tmp, 'ashomel-editor.png');
      await seeded.screenshot({ path: png });
      webp(png, 'ashomel-editor');
      await seeded.close();
    }

    for (const [name, street, x, y] of [['ashomel-foot', 'foot', 260, 2300], ['ashomel-rim', 'rim', 1850, 420]]) {
      if (!zone || !want(name)) continue;
      await tab.goto(`${base}/play/?mapdraft=${ASHOMEL_ID}&street=${street}&streetx=${x}&streety=${y}&autostart=1&hstip=0&questoffer=off`);
      await tab.waitForFunction(() => window.groddleQA?.snapshot?.()?.street && document.getElementById('overlay')?.classList.contains('hidden'), null, { timeout: 120_000 });
      await tab.waitForTimeout(3000);
      // The street in view: the activity log folded away.
      await tab.evaluate(() => document.querySelector('[data-social-collapse][aria-expanded="true"]')?.click());
      await tab.waitForTimeout(7000);
      await shot(name);
    }
    await ctx.close();
  } finally {
    await chrome.close();
    await server.stop();
    rmSync(tmp, { recursive: true, force: true });
  }
}

main().catch((e) => { console.error(e.stack || e.message); process.exit(1); });
